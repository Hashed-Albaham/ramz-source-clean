import * as types from './types.js';
import { sendEmail } from './mail.js';
import { POLICY, purgeAtIso, daysUntilPurge, graceAvailable, graceEndIso } from './policy.js';
import { plan, planLimit } from './config.js';
// الصيانة اليومية: ترحيل المسحات إلى عدّ يومي، ثم حذف الخام القديم.
//
// القاعدة التي يقوم عليها التصميم: scan_daily يُحسب من الصفوف الخام قبل أن
// تُحذف، فحذف الخام لا يفقد رقماً. وإعادة الترحيل تستبدل القيمة (المفتاح
// code_id+day) فلا تضاعف العدّ لو نُفّذ الأمر مرتين أو نُفّذ بعد فشل جزئي.
//
// التشغيل: Cron Trigger يومي، ومسار إداري يدوي POST /admin/maintenance
// يستدعي نفس الدالة. كلاهما يمر من هنا، فلا يوجد مسار صيانة ثانٍ بمنطق مختلف.

import * as db from './db.js';

// الخام يبقى ٩٠ يوماً: كافٍ لتفاصيل المسحات التي ينظر إليها العميل، ويحدّ من
// نمو الجدول. ما بعده يبقى مجموعاً يوماً بيوم.
export const RAW_RETENTION_DAYS = 90;
// العدّ اليومي يبقى ١٣ شهراً: يغطي مقارنة سنة كاملة زائد شهراً.
export const ROLLUP_RETENTION_MONTHS = 13;

// الحذف على دفعات: كل دفعة صفوف محدودة، والعدد الكلي لكل تشغيل محدود أيضاً،
// كي لا يستهلك تشغيل واحد حصة الكتابة اليومية لـ D1.
const PRUNE_CHUNK = 5000;
// ٢٠ دفعة × ٥٠٠٠ = ١٠٠٬٠٠٠ صف في تشغيل واحد، وهذا سقف الكتابة اليومي كله على
// الخطة المجانية، والتشغيل 02:17 أي بعد إصفار الحصة بـ17 دقيقة: تشغيل يستدرك
// تراكماً يستهلك الحصة كلها عند الفجر فتبقى المنصة 22 ساعة بلا كتابة. خمس دفعات
// (25,000 صفاً) تُبقي الاستدراك مستمراً أياماً وتُبقي المنصة حيّة.
const PRUNE_CHUNKS_PER_RUN = 5;

const DAY_MS = 86400000;

const dayOf = (iso) => String(iso).slice(0, 10);

export function addDays(day, count) {
  const base = Date.parse(`${day}T00:00:00Z`);
  return new Date(base + count * DAY_MS).toISOString().slice(0, 10);
}

function addMonths(day, count) {
  const [year, month, rest] = day.split('-');
  const date = new Date(Date.UTC(Number(year), Number(month) - 1 + count, 1));
  return `${date.toISOString().slice(0, 7)}-${rest}`;
}

/**
 * يشغّل الصيانة كاملة ويعيد ملخصاً صريحاً بما حدث.
 * @returns {Promise<{today:string, rolledFrom:string|null, rolledTo:string|null, cursor:string,
 *   rawCutoff:string, prunedRows:number, prunedDays:number, prunedSessions:number,
 *   pruneSkipped:string|null}>}
 */
// نهاية المهلة: الرموز الزائدة تُوقَف (لا تُحذف) ويُمحى تاريخ المهلة.
// تُستدعى من المؤقت اليومي ومن المسار الإداري، في مسار واحد لا نسختين.
export async function applyDueGrace(env, now = db.nowIso()) {
  const due = await db.dueGraceUsers(env, now);
  let paused = 0;
  for (const row of due) {
    const limit = Number(planLimit(row.plan));
    paused += await db.pauseExcessCodes(env, row.id, limit);
    // grace_ends_at يبقى: هو مرجع بداية إخفاء الصور، ومحوُه يفقد عدّاد المسح.
    // الإيقاف نفسه متكرر بأمان: الرموز الموقوفة خارج فلتر is_active = 1.
    await db.markGraceApplied(env, row.id);
  }
  return { users: due.length, paused };
}

// نهاية التجربة المجانية: عودة تلقائية إلى الخطة المجانية بسياسة الهبوط نفسها
// (مهلة إن كانت متاحة، وإلا إيقاف الزائد بلا حذف). لا يبقى حساب على خطة مدفوعة
// بلا دفع، ولا يُمسّ حساب دفع فعلاً لأن تغيير الخطة صراحةً يمحو تاريخ النهاية.
export async function applyDueTrials(env, now = db.nowIso()) {
  const due = await db.trialsDue(env, now);
  let paused = 0;
  let graced = 0;
  for (const user of due) {
    await db.setPlan(env, user.id, 'free');
    await db.clearTrial(env, user.id);
    const limit = Number(planLimit('free'));
    const used = Number(await db.countCodes(env, user.id));
    if (limit >= 0 && used > limit) {
      if (graceAvailable(user.last_grace_at, now)) {
        await db.startGrace(env, user.id, now, graceEndIso(now));
        graced += 1;
      } else {
        paused += await db.pauseExcessCodes(env, user.id, limit);
        await db.setHideStart(env, user.id, now);
      }
    } else {
      await db.clearGrace(env, user.id);
    }
    await db.audit(env, null, 'trial_ended', `user:${user.id}`, `plan=free used=${used} limit=${limit}`);
  }
  return { users: due.length, paused, graced };
}

// مسح صور الحسابات التي أخفت صورها وانتهت مدة الإخفاء، مع تحذيرين مسبقين.
// لا يمسّ رمزاً ولا محتواه النصي ولا إحصائياته: يحذف ملفات R2 ومراجع الصور فقط،
// ويسجّل كل مسح في photo_purges. الحساب المدفوع لا يُمسّ أبداً.
export async function applyPhotoPurge(env, now = db.nowIso()) {
  const summary = { warned30: 0, warned7: 0, purged: 0, objects: 0 };
  const users = await db.usersWithHiddenPhotos(env);
  for (const user of users) {
    // خطة تتضمن الصور (ترقية أو تغيير) تلغي العدّاد نهائياً.
    // «خطة تتضمن صوراً» تُقرأ من حدّ الصور لا من حدّ الرموز.
    if (Number(plan(user.plan).photoLimit ?? 0) !== 0) {
      await db.clearGrace(env, user.id);
      continue;
    }
    const days = daysUntilPurge(user.grace_ends_at, now);
    if (days === null) continue;
    if (days <= 0) {
      const codes = await db.listUserMenuCodes(env, user.id);
      let removed = 0;
      for (const code of codes) {
        const content = types.parseContent(code.content);
        const keys = [...types.mediaKeys(content)];
        if (!keys.length) continue;
        for (const key of keys) {
          if (env.MEDIA) {
            try {
              await env.MEDIA.delete(key);
            } catch {
              // ملف مفقود لا يمنع تنظيف المرجع.
            }
          }
        }
        // المرجع يُزال من المحتوى، وبقية المحتوى يبقى كما هو حرفياً.
        const stripped = { ...content, sections: (content.sections || []).map((section) => ({
          ...section,
          items: (section.items || []).map((item) => ({ ...item, image: '' })),
        })) };
        await db.updateCode(env, code.id, { content: types.dumpContent(stripped) });
        await db.logPhotoPurge(env, user.id, code.id, keys.length);
        removed += keys.length;
      }
      summary.purged += 1;
      summary.objects += removed;
      continue;
    }
    if (days <= 7 && !user.photo_warned_7) {
      await warnPurge(env, user, days, now);
      await db.markPhotoWarning(env, user.id, 7);
      summary.warned7 += 1;
    } else if (days <= 30 && !user.photo_warned_30) {
      await warnPurge(env, user, days, now);
      await db.markPhotoWarning(env, user.id, 30);
      summary.warned30 += 1;
    }
  }
  return summary;
}

async function warnPurge(env, user, days, now) {
  const at = purgeAtIso(user.grace_ends_at);
  const subject = days <= 7
    ? `صور رموزك ستُمسح خلال ${days} يوماً`
    : `صور رموزك ستُمسح بعد ${days} يوماً`;
  const body = [
    'صور أصنافك في الخطط المدفوعة، وقد أخفيناها بعد انتهاء مهلة خطتك.',
    `تاريخ المسح: ${at.slice(0, 10)}.`,
    `المتبقي: ${days} يوماً.`,
    'الترقية قبل هذا التاريخ تعيد الصور فوراً وتوقف العدّاد.',
  ].join('\n');
  try {
    await sendEmail(env, { to: user.email, subject, text: body, tag: 'photo_purge' });
  } catch {
    // البريد غير موصول في هذه النسخة: التحذير يظهر في /billing أيضاً.
  }
}

// تذكير قبل انتهاء المهلة بيومين: صف واحد لكل حساب، ونصّه يقول ما الذي يتوقف
// ومتى وكيف تعود. لا يُرسل لحساب لا رموز له ولا لحساب خطته تتضمن رموزه.
export async function applyGraceReminder(env, now = db.nowIso()) {
  const until = new Date(Date.parse(now) + 2 * 86400000).toISOString();
  const due = await db.graceReminderDue(env, now, until);
  let sent = 0;
  for (const user of due) {
    const limit = Number(planLimit(user.plan));
    const codes = Number(user.codes || 0);
    if (limit < 0 || codes <= limit) continue; // لا شيء سيتوقف
    const over = codes - limit;
    const days = Math.max(1, Math.ceil((Date.parse(user.grace_ends_at) - Date.parse(now)) / 86400000));
    const endsOn = String(user.grace_ends_at).slice(0, 10);
    const subject = 'تنبيه: رموزك الزائدة ستتوقف قريباً';
    // العربية لا تقول «1 يوم» ولا «1 رموز». القاعدة: 1 ← «واحد»، 2 ← المثنى،
    // 3-10 ← جمع، 11+ ← تمييز مفرد منصوب. تُحسب لكل عدد على حدة.
    const countWord = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two
      : n >= 3 && n <= 10 ? `${n} ${few}` : `${n} ${many}`);
    const codesWord = countWord(codes, 'رمز واحد', 'رمزان', 'رموز', 'رمزاً');
    const limitWord = countWord(limit, 'رمز واحد', 'رمزين', 'رموز', 'رمزاً');
    const daysWord = days === 1 ? 'يوم واحد' : days === 2 ? 'يومين'
      : days >= 3 && days <= 10 ? `${days} أيام` : `${days} يوماً`;
    const stopPhrase = over === 1 ? 'يتوقف رمز واحد'
      : over === 2 ? 'يتوقف رمزان'
        : `تتوقف ${countWord(over, '', '', 'رموز', 'رمزاً')}`;
    const body = [
      `خطتك الحالية تسمح بـ${limitWord}، ولديك ${codesWord}.`,
      `بعد ${daysWord} (${endsOn}) ${stopPhrase} عن العمل: تبقى محفوظة ولا تُحذف، لكن الزائر يرى صفحة «غير متاح».`,
      'لتعود كلها فوراً: ارقِ خطتك من صفحة الأسعار، أو احذف الرموز الزائدة قبل التاريخ.',
      'المسحات المسجّلة لا تُفقد، وتعود مع الرموز عند الترقية.',
    ].join('\n');
    try {
      await sendEmail(env, { to: user.email, subject, text: body });
    } catch (error) {
      await db.addOutbox(env, user.email, subject, body);
    }
    await db.markGraceNotice(env, user.id, user.grace_ends_at);
    await db.audit(env, null, 'grace_notice', `user:${user.id}`, `ends=${endsOn} over=${over}`);
    sent += 1;
  }
  return { sent };
}

export async function runMaintenance(env, { now = db.nowIso() } = {}) {
  const today = dayOf(now);
  const yesterday = addDays(today, -1);
  const rawCutoff = addDays(today, -RAW_RETENTION_DAYS);
  const summary = {
    today,
    rolledFrom: null,
    rolledTo: null,
    cursor: '',
    rawCutoff,
    prunedRows: 0,
    prunedDays: 0,
    prunedSessions: 0,
    pruneSkipped: null,
  };

  // ١) الترحيل: كل الأيام المكتملة من أول يوم غير مرحّل حتى أمس، في عبارة
  //    واحدة. الحجم في التشغيل اليومي العادي يوم واحد؛ والاستدراك بعد انقطاع
  //    يقرأ كل الصفوف الخام الباقية مرة واحدة، وهي محدودة بنافذة الاحتفاظ.
  let cursor = await db.getSetting(env, 'scan_rollup_day');
  if (!cursor) {
    const earliest = await db.earliestScanDay(env);
    cursor = earliest && earliest < today ? earliest : null;
  }
  if (cursor && cursor <= yesterday) {
    await db.rollupScanRange(env, cursor, addDays(yesterday, 1));
    summary.rolledFrom = cursor;
    summary.rolledTo = yesterday;
    // يُحفظ الحد قبل الحذف: لو فشل التشغيل بعد الحذف لا يُعاد ترحيل يوم محذوف.
    await db.setSetting(env, 'scan_rollup_day', today);
    cursor = today;
  }
  summary.cursor = cursor || today;

  // ٢) حذف الخام القديم، بشرط أن يكون الترحيل قد تجاوز حد الاحتفاظ فعلاً.
  //    الشرط يمنع حالة واحدة فقط: أن يُحذف صف خام لم يُجمَع بعد.
  if (summary.cursor >= rawCutoff) {
    for (let i = 0; i < PRUNE_CHUNKS_PER_RUN; i += 1) {
      const removed = await db.pruneScansBefore(env, `${rawCutoff}T00:00:00Z`, PRUNE_CHUNK);
      summary.prunedRows += removed;
      if (removed < PRUNE_CHUNK) break;
    }
  } else {
    summary.pruneSkipped = `rollup cursor ${summary.cursor} has not reached the raw cutoff ${rawCutoff}`;
  }

  // ٣) حذف العدّ اليومي الأقدم من ١٣ شهراً.
  summary.prunedDays = await db.pruneRollupBefore(env, addMonths(today, -ROLLUP_RETENTION_MONTHS));

  // ٤) الجلسات المنتهية: كانت تُحذف عند كل دخول، وصارت هنا مرة في اليوم.
  summary.prunedSessions = await db.purgeExpiredSessions(env);

  // ٥) صفوف نوافذ الحد: كل ما انتهت نافذته (أقدم من ساعة) يُحذف، وإلا نما
  // الجدول صفاً لكل عنوان يزور /p/ إلى الأبد.
  summary.prunedRateLimits = await db.purgeRateLimits(env, 3600);

  // نهاية المهلة: إيقاف الزائد عن الحد لمن انتهت مهلته اليوم.
  // مسح الصور المستحقة وتحذيراتها.
  const purge = await applyPhotoPurge(env, now);
  summary.photoWarned30 = purge.warned30;
  summary.photoWarned7 = purge.warned7;
  summary.photoPurgedUsers = purge.purged;
  summary.photoPurgedObjects = purge.objects;

  // التذكير قبل الإيقاف: يُرسل قبل applyDueGrace في التشغيل نفسه، فمن تنتهي
  // مهلته اليوم لا يُوقف بلا إنذار سبق.
  const reminder = await applyGraceReminder(env, now);
  summary.graceReminded = reminder.sent;

  const grace = await applyDueGrace(env, now);
  summary.graceUsers = grace.users;
  // الإيقاف قد يقع من مسار الخطة لا من المهلة، فالعدّادان يُعرضان معاً.
  summary.gracePaused = grace.paused;
  summary.planLimitPaused = grace.planPaused ?? 0;

  // نهاية التجارب: الحساب التجريبي المنتهي يعود مجانياً هنا، لا بيد أحد.
  const trials = await applyDueTrials(env, now);
  summary.trialEnded = trials.users;
  summary.trialPaused = trials.paused;
  summary.trialGraced = trials.graced;

  return summary;
}
