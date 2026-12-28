// كل استعلامات D1 في مكان واحد. كل قيمة تُمرَّر كمعامل مربوط،
// ولا يُبنى أي استعلام بدمج نص من المستخدم.

import { SCHEMA } from './schema.js';

let schemaReady = false;

export async function ensureSchema(env) {
  // في الإنتاج المخطط يأتي من الترحيلات وحدها: كل جدول وكل فهرس موجود في ملف
  // ترحيل مطبَّق. تشغيل العشرين عبارة على أول طلب من كل عازل جديد كان يستهلك
  // قراءات وكتابات D1 بلا فائدة، فيُتخطّى حين يكون ENVIRONMENT=production.
  if (env.ENVIRONMENT === 'production') return;
  if (schemaReady) return;
  await env.DB.batch(SCHEMA.map((sql) => env.DB.prepare(sql)));
  schemaReady = true;
}

export function nowIso() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export function isoIn({ days = 0, minutes = 0 } = {}) {
  return new Date(Date.now() + days * 86400000 + minutes * 60000)
    .toISOString()
    .replace(/\.\d{3}Z$/, 'Z');
}

export function daysAgoIso(days) {
  return isoIn({ days: -days });
}

export const one = (env, sql, ...params) => env.DB.prepare(sql).bind(...params).first();
export const all = async (env, sql, ...params) =>
  (await env.DB.prepare(sql).bind(...params).all()).results ?? [];
export const run = (env, sql, ...params) => env.DB.prepare(sql).bind(...params).run();

const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';

export function newSlug(length = 8) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  let out = '';
  for (let i = 0; i < length; i += 1) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

// ---------------------------------------------------------------- المستخدمون

export async function createUser(env, {
  email,
  passwordHash,
  displayName = '',
  plan = 'free',
  isAdmin = false,
  emailVerified = false,
  verificationRequired = false,
  googleSub = null,
}) {
  const timestamp = nowIso();
  const result = await run(
    env,
    `INSERT INTO users (email, display_name, password_hash, plan, status, is_admin, created_at,
                        email_verified, email_verified_at, verification_required, google_sub)
     VALUES (?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?)`,
    email, displayName, passwordHash, plan, isAdmin ? 1 : 0, timestamp,
    emailVerified ? 1 : 0, emailVerified ? timestamp : null,
    verificationRequired ? 1 : 0, googleSub,
  );
  return getUser(env, result.meta.last_row_id);
}

export const getUser = (env, id) => one(env, 'SELECT * FROM users WHERE id = ?', id);
export const getUserByEmail = (env, email) => one(env, 'SELECT * FROM users WHERE email = ?', email);
export const countUsers = async (env) => (await one(env, 'SELECT COUNT(*) AS n FROM users'))?.n ?? 0;
export const listAdminEmails = async (env) =>
  (await all(env, "SELECT email FROM users WHERE is_admin = 1 AND status = 'active'")).map((row) => row.email);

export const countAdmins = async (env) => (await one(env, 'SELECT COUNT(*) AS n FROM users WHERE is_admin = 1'))?.n ?? 0;

export const getUserByGoogleSub = (env, sub) => one(env, 'SELECT * FROM users WHERE google_sub = ?', sub);

export const markEmailVerified = (env, id) =>
  run(env, 'UPDATE users SET email_verified = 1, email_verified_at = ? WHERE id = ?', nowIso(), id);

export const setGoogleSub = (env, id, sub) =>
  run(env, 'UPDATE users SET google_sub = ?, email_verified = 1, email_verified_at = ? WHERE id = ?',
    sub, nowIso(), id);

// ---------------------------------------------------------------- أكواد البريد

export const createEmailCode = (env, { userId, email, codeHash, expiresAt, ipHash = '' }) =>
  run(env,
    `INSERT INTO email_codes (user_id, email, code_hash, created_at, expires_at, attempts, ip_hash)
     VALUES (?, ?, ?, ?, ?, 0, ?)`,
    userId, email, codeHash, nowIso(), expiresAt, ipHash);

export const latestEmailCode = (env, userId) =>
  one(env,
    'SELECT * FROM email_codes WHERE user_id = ? AND consumed_at IS NULL ORDER BY id DESC LIMIT 1',
    userId);

export const consumeEmailCode = (env, id) =>
  run(env, 'UPDATE email_codes SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL', nowIso(), id);

export const consumeAllEmailCodes = (env, userId) =>
  run(env, 'UPDATE email_codes SET consumed_at = ? WHERE user_id = ? AND consumed_at IS NULL', nowIso(), userId);

export const bumpEmailCodeAttempts = (env, id) =>
  run(env, 'UPDATE email_codes SET attempts = attempts + 1 WHERE id = ?', id);

export const countEmailCodes = (env, userId) =>
  one(env, 'SELECT COUNT(*) AS n FROM email_codes WHERE user_id = ?', userId);

// ---------------------------------------------------------------- حالات OAuth

export const createOAuthState = (env, { stateHash, codeVerifier, nonce, expiresAt, ipHash = '' }) =>
  run(env,
    `INSERT INTO oauth_states (state_hash, code_verifier, nonce, created_at, expires_at, ip_hash)
     VALUES (?, ?, ?, ?, ?, ?)`,
    stateHash, codeVerifier, nonce, nowIso(), expiresAt, ipHash);

// استهلاك ذرّي: لا ينجح إلا مرة واحدة، ولا بعد انتهاء الصلاحية.
export async function consumeOAuthState(env, stateHash) {
  const result = await run(
    env,
    `UPDATE oauth_states SET consumed_at = ?
     WHERE state_hash = ? AND consumed_at IS NULL AND expires_at > ?`,
    nowIso(), stateHash, nowIso(),
  );
  if (result.meta.changes !== 1) return null;
  return one(env, 'SELECT * FROM oauth_states WHERE state_hash = ?', stateHash);
}

export const updatePassword = (env, id, hash) => run(env, 'UPDATE users SET password_hash = ? WHERE id = ?', hash, id);
export const updateDisplayName = (env, id, name) => run(env, 'UPDATE users SET display_name = ? WHERE id = ?', name, id);
export const setPlan = (env, id, plan) => run(env, 'UPDATE users SET plan = ? WHERE id = ?', plan, id);

// التجربة المجانية: تبدأ مرة واحدة لكل حساب. الشرط داخل جملة UPDATE نفسها، فلا
// تبدأ تجربتان ولو ضُغط الزر مرتين في اللحظة ذاتها.
export const startTrial = (env, id, startedAt, endsAt) =>
  run(env, "UPDATE users SET trial_used_at = ?, trial_ends_at = ? WHERE id = ? AND trial_used_at = ''",
    startedAt, endsAt, id);
export const clearTrial = (env, id) => run(env, "UPDATE users SET trial_ends_at = '' WHERE id = ?", id);
export const trialsDue = (env, now) =>
  all(env, "SELECT * FROM users WHERE trial_ends_at != '' AND trial_ends_at <= ?", now);

// ---------------------------------------------------------------- سياسة الهبوط

export const startGrace = (env, userId, startedAt, endsAt) =>
  run(env, 'UPDATE users SET grace_started_at = ?, grace_ends_at = ?, last_grace_at = ? WHERE id = ?',
    startedAt, endsAt, startedAt, userId);

// بداية الإخفاء: تُمحى بداية المهلة ويُثبَّت تاريخ النهاية مرجعاً لعدّاد المسح.
export const setHideStart = (env, userId, at) =>
  run(env, "UPDATE users SET grace_started_at = '', grace_ends_at = ? WHERE id = ?", at, userId);

// المهلة طُبّقت: تُمحى بدايتها ويبقى تاريخ نهايتها مرجعاً لإخفاء الصور.
export const markGraceApplied = (env, userId) =>
  run(env, "UPDATE users SET grace_started_at = '' WHERE id = ?", userId);

export const clearGrace = (env, userId) =>
  run(env, "UPDATE users SET grace_started_at = '', grace_ends_at = '' WHERE id = ?", userId);

// إيقاف الرموز الزائدة عن الحد: لا حذف. الترتيب ثابت ومعلن: الأقدم أولاً يبقى
// عاملاً، ثم الأكثر مسحاً عند تساوي التاريخ، والبقية تُوقَف.
export async function pauseExcessCodes(env, userId, limit) {
  const keep = Number(limit);
  if (!Number.isFinite(keep) || keep < 0) return 0;
  // جملة واحدة بدل قراءة + تحديث لكل رمز زائد: كانت حلقة الصيانة تكتب حتى
  // ٨ جمل لكل حساب، وسقف الخطة ١٠٠٠ استعلام لكل استدعاء — ~١٥٠ حساباً تبلغه.
  // نفس الترتيب المعلن (الأقدم أولاً يبقى، ثم الأكثر مسحاً)، والناتج نفسه.
  const result = await run(env,
    `UPDATE codes SET is_active = 0, paused_reason = 'plan_limit'
      WHERE user_id = ? AND is_active = 1
        AND id NOT IN (SELECT id FROM codes WHERE user_id = ? AND is_active = 1
                        ORDER BY created_at ASC, scans_total DESC, id ASC LIMIT ?)`,
    userId, userId, keep);
  return result.meta?.changes ?? 0;
}

// الترقية تعيد كل شيء فوراً: ما أوقفه الحدّ يعود عاملاً.
export async function resumePausedCodes(env, userId) {
  const result = await run(env,
    "UPDATE codes SET is_active = 1, paused_reason = '' WHERE user_id = ? AND paused_reason = 'plan_limit'", userId);
  return result.meta?.changes ?? 0;
}

export const usersWithHiddenPhotos = (env) => all(env,
  "SELECT id, email, plan, grace_ends_at, photo_warned_30, photo_warned_7 FROM users WHERE grace_ends_at != ''");

export const markPhotoWarning = (env, userId, which) =>
  run(env, `UPDATE users SET photo_warned_${which === 30 ? '30' : '7'} = ? WHERE id = ?`, nowIso(), userId);

export const logPhotoPurge = (env, userId, codeId, objects) =>
  run(env, 'INSERT INTO photo_purges (user_id, code_id, objects, purged_at) VALUES (?, ?, ?, ?)',
    userId, codeId, objects, nowIso());

export const listUserMenuCodes = (env, userId) => all(env,
  "SELECT id, content FROM codes WHERE user_id = ? AND type = 'menu'", userId);

export const dueGraceUsers = (env, now) => all(env,
  "SELECT id, plan FROM users WHERE grace_ends_at != '' AND grace_ends_at <= ?", now);

// من تنتهي مهلته خلال يومين ولم يُذكَّر بعد لهذه المهلة نفسها. لا نذكّر حساباً
// بلا رموز (لا شيء يتوقف) ولا حساباً خطته تتضمن رموزه (لا مهلة أصلاً).
export const graceReminderDue = (env, now, until) => all(env,
  `SELECT u.id, u.email, u.plan, u.grace_ends_at, COUNT(c.id) AS codes
     FROM users u LEFT JOIN codes c ON c.user_id = u.id
    WHERE u.grace_ends_at != '' AND u.grace_ends_at > ? AND u.grace_ends_at <= ?
      AND u.grace_notice_at <> u.grace_ends_at AND u.status = 'active'
    GROUP BY u.id`, now, until);

export const markGraceNotice = (env, userId, graceEndsAt) =>
  run(env, 'UPDATE users SET grace_notice_at = ? WHERE id = ?', graceEndsAt, userId);

export const setStatus = (env, id, status) => run(env, 'UPDATE users SET status = ? WHERE id = ?', status, id);
export const touchLogin = (env, id) => run(env, 'UPDATE users SET last_login_at = ? WHERE id = ?', nowIso(), id);

export async function listUsers(env, search = '', limit = 200) {
  if (search) {
    const pattern = `%${search}%`;
    return all(
      env,
      `SELECT u.*, (SELECT COUNT(*) FROM codes c WHERE c.user_id = u.id) AS code_count
       FROM users u WHERE u.email LIKE ? OR u.display_name LIKE ?
       ORDER BY u.id DESC LIMIT ?`,
      pattern, pattern, limit,
    );
  }
  return all(
    env,
    `SELECT u.*, (SELECT COUNT(*) FROM codes c WHERE c.user_id = u.id) AS code_count
     FROM users u ORDER BY u.id DESC LIMIT ?`,
    limit,
  );
}

// ---------------------------------------------------------------- الجلسات
// في D1 لا KV: القراءة بعد الكتابة متسقة فوراً، فلا يُطرد مستخدم سجّل الدخول للتو.

export async function createSessionRow(env, { tokenHash, userId, expiresAt, ipHash = '', userAgent = '' }) {
  await run(
    env,
    `INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_seen_at, ip_hash, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    tokenHash, userId, nowIso(), expiresAt, nowIso(), ipHash, String(userAgent).slice(0, 300),
  );
}

export const getSessionRow = (env, tokenHash) =>
  one(env, 'SELECT * FROM sessions WHERE token_hash = ?', tokenHash);

// الجلسة وصاحبها في قراءة واحدة بدل قراءتين على كل طلب مسجَّل. الحقول تُسمّى
// صراحةً كي لا يتصادم user_agent أو created_at بين الجدولين.
export const getSessionUser = (env, tokenHash) =>
  one(
    env,
    `SELECT u.*,
            s.expires_at     AS session_expires_at,
            s.created_at     AS session_created_at,
            s.last_seen_at   AS session_last_seen_at,
            s.token_hash     AS session_token_hash
       FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?`,
    tokenHash,
  );

export const deleteSessionRow = (env, tokenHash) =>
  run(env, 'DELETE FROM sessions WHERE token_hash = ?', tokenHash);

// تحديث آخر نشاط. يُستدعى بساعة كأقصى تردد لكل جلسة، لا في كل طلب.
export const touchSession = (env, tokenHash, at) =>
  run(env, 'UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?', at, tokenHash);

export const deleteUserSessions = (env, userId) =>
  run(env, 'DELETE FROM sessions WHERE user_id = ?', userId);

export const purgeExpiredSessions = async (env) =>
  (await run(env, 'DELETE FROM sessions WHERE expires_at <= ?', nowIso())).meta?.changes ?? 0;

// ---------------------------------------------------------------- الرموز

export const countPausedByPlan = async (env, userId) =>
  (await one(env, 'SELECT COUNT(*) AS n FROM codes WHERE user_id = ? AND is_active = 0 AND paused_reason = ?', userId, 'plan_limit'))?.n ?? 0;

export const countCodes = async (env, userId) =>
  (await one(env, 'SELECT COUNT(*) AS n FROM codes WHERE user_id = ?', userId))?.n ?? 0;

// النشط وحده: هو ما يقارَن بحدّ الخطة عند التفعيل. العدّ الكلي يشمل الموقوف
// فيمنع التفعيل حتى بعد إيقاف رمز آخر، وهو عكس المطلوب.
export const countActiveCodes = async (env, userId) =>
  (await one(env, 'SELECT COUNT(*) AS n FROM codes WHERE user_id = ? AND is_active = 1', userId))?.n ?? 0;

export async function createCodeWithinLimit(env, { userId, limit, name, type, destination, content }) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const slug = newSlug();
    const timestamp = nowIso();
    const result = await run(
      env,
      `INSERT INTO codes (user_id, slug, name, type, destination, content, is_active, scans_total, created_at, updated_at)
       SELECT ?, ?, ?, ?, ?, ?, 1, 0, ?, ?
       WHERE (SELECT COUNT(*) FROM codes WHERE user_id = ?) < ?`,
      userId, slug, name, type, destination, content, timestamp, timestamp, userId, limit,
    );
    if (result.meta.changes === 1) {
      const code = await one(env, 'SELECT * FROM codes WHERE slug = ?', slug);
      return { code, limited: false };
    }
    const used = await countCodes(env, userId);
    if (used >= limit) return { code: null, limited: true, used };
  }
  throw new Error('تعذر توليد رابط قصير فريد');
}

export const listCodes = (env, userId) =>
  all(env, 'SELECT * FROM codes WHERE user_id = ? ORDER BY id DESC', userId);

// القرار الإداري يُقرأ مع صف الرمز في الاستعلام نفسه: صفحة 410 ولوحة المشترك
// تحتاجان السبب، وقراءة ثانية في مسار المسحة تكلّف بلا داعٍ. الربط على مفتاح
// أساسي، فلا يضيف استعلاماً بل عمودين.
const CODE_WITH_DECISION = `c.*, m.reason_ar AS enforce_reason_ar, m.reason_en AS enforce_reason_en,
            m.ref AS enforce_ref, m.final AS enforce_final_flag`;

export const getCode = (env, id) =>
  one(env,
    `SELECT ${CODE_WITH_DECISION} FROM codes c
       LEFT JOIN moderation_actions m ON m.id = c.enforce_action_id
      WHERE c.id = ?`, id);

export const getCodeForUser = (env, id, userId) =>
  one(env,
    `SELECT ${CODE_WITH_DECISION} FROM codes c
       LEFT JOIN moderation_actions m ON m.id = c.enforce_action_id
      WHERE c.id = ? AND c.user_id = ?`, id, userId);

export const getCodeBySlug = (env, slug) =>
  one(
    env,
    `SELECT ${CODE_WITH_DECISION}, u.status AS owner_status, u.email AS owner_email, u.plan AS owner_plan, u.grace_ends_at AS owner_grace_ends_at
     FROM codes c JOIN users u ON u.id = c.user_id
     LEFT JOIN moderation_actions m ON m.id = c.enforce_action_id
     WHERE c.slug = ?`,
    slug,
  );

export async function updateCode(env, id, fields) {
  const sets = [];
  const values = [];
  for (const [column, value] of Object.entries(fields)) {
    sets.push(`${column} = ?`);
    values.push(value);
  }
  if (!sets.length) return;
  sets.push('updated_at = ?');
  values.push(nowIso(), id);
  await run(env, `UPDATE codes SET ${sets.join(', ')} WHERE id = ?`, ...values);
}

export const saveCodeDesign = (env, codeId, designJson) =>
  run(env, 'UPDATE codes SET design = ?, updated_at = ? WHERE id = ?', designJson, nowIso(), codeId);

export async function deleteCode(env, id) {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM scans WHERE code_id = ?').bind(id),
    env.DB.prepare('DELETE FROM scan_daily WHERE code_id = ?').bind(id),
    env.DB.prepare('DELETE FROM codes WHERE id = ?').bind(id),
  ]);
}

export const listAllCodes = (env, limit = 200) =>
  all(
    env,
    `SELECT c.*, u.email AS owner_email, m.ref AS enforce_ref, m.reason_ar AS enforce_reason_ar
       FROM codes c JOIN users u ON u.id = c.user_id
       LEFT JOIN moderation_actions m ON m.id = c.enforce_action_id
      ORDER BY c.id DESC LIMIT ?`,
    limit,
  );

export const countAllCodes = async (env) => (await one(env, 'SELECT COUNT(*) AS n FROM codes'))?.n ?? 0;

// ---------------------------------------------------------------- المسحات

// تسجيل مسحة واحدة: صف اليوم يُحدَّث (عدد + عدّاد جهاز + عدّاد مصدر + أول
// وآخر وقت)، والعدّ الشهري في صف الرمز. لا صف مسحة فردية بعد اليوم.
export async function recordScan(env, codeId, {
  ipHash = '', userAgent = '', referer = '', device = 'other', source = 'direct',
  scanCap = -1, at = null,
} = {}) {
  const stamp = at || nowIso();
  const month = stamp.slice(0, 7);
  const minute = stamp.slice(0, 16);
  const day = stamp.slice(0, 10);
  const devicePath = jsonPath(device);
  const sourcePath = jsonPath(source);
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO scan_daily (code_id, day, scans, devices, sources, first_at, last_at)
       VALUES (?1, ?2, 1, json_object(?3, 1), json_object(?4, 1), ?5, ?5)
       ON CONFLICT(code_id, day) DO UPDATE SET
         scans = scans + 1,
         devices = json_set(devices, ?6, COALESCE(json_extract(devices, ?6), 0) + 1),
         sources = json_set(sources, ?7, COALESCE(json_extract(sources, ?7), 0) + 1),
         first_at = CASE WHEN first_at = '' OR ?5 < first_at THEN ?5 ELSE first_at END,
         last_at = CASE WHEN ?5 > last_at THEN ?5 ELSE last_at END`,
    ).bind(codeId, day, device, source, stamp, devicePath, sourcePath),
    env.DB.prepare(
      `UPDATE codes SET
         scans_total = scans_total + 1,
         month_scans = CASE WHEN month_key = ?1 THEN month_scans + 1 ELSE 1 END,
         cap_hit_at = CASE
           WHEN ?2 >= 0
            AND (CASE WHEN month_key = ?1 THEN month_scans + 1 ELSE 1 END) > ?2
            AND cap_hit_at = '' THEN ?3
           ELSE cap_hit_at END,
         month_key = ?1,
         minute_scans = CASE WHEN minute_key = ?5 THEN minute_scans + 1 ELSE 1 END,
         minute_key = ?5,
         updated_at = ?3
       WHERE id = ?4`,
    ).bind(month, scanCap, stamp, codeId, minute),
    // تعليم الحساب مرة واحدة عند أول تجاوز. لا يكتب شيئاً قبل ذلك.
    env.DB.prepare(
      `UPDATE users SET scan_flagged_at = ?1
        WHERE id = (SELECT user_id FROM codes WHERE id = ?2)
          AND scan_flagged_at = ''
          AND EXISTS (SELECT 1 FROM codes WHERE id = ?2 AND cap_hit_at != '')`,
    ).bind(stamp, codeId),
  ]);
}

// مسار JSON لمفتاح قد يحمل نقطة (مضيف مثل example.com)، فَيُقتبس.
function jsonPath(key) {
  return `$."${String(key || 'other').replace(/["\\]/g, '')}"`;
}

// مجموع مسحات الحساب في الدقيقة نفسها: قراءة لا كتابة، فلا يضيف حدُّ الحساب
// صفّ عدّاد ثانياً على كل مسحة.
export const accountMinuteScans = async (env, userId, minuteKey) =>
  (await one(
    env,
    'SELECT COALESCE(SUM(minute_scans), 0) AS n FROM codes WHERE user_id = ? AND minute_key = ?',
    userId, minuteKey,
  ))?.n ?? 0;

// شهر آخر إشعار أُرسل لصاحب الحساب عن تجاوز سقف المسحات.
export const setScanNoticeMonth = (env, userId, month) =>
  run(env, 'UPDATE users SET scan_notice_month = ? WHERE id = ?', month, userId);

// إحصاء رمز واحد من صفوف الأيام: الإجمالي، واليوم، وآخر ٧ و٣٠ يوماً، وأعلى
// الأجهزة والمصادر. لا جدول مسحات فردية، فلا قراءة صفوف خام.
export async function scanSummary(env, codeId, { today = new Date().toISOString().slice(0, 10) } = {}) {
  const dayShift = (days) => {
    const base = Date.parse(`${today}T00:00:00Z`) + days * 86400000;
    return new Date(base).toISOString().slice(0, 10);
  };
  const rows = await all(
    env,
    'SELECT day, scans, devices, sources, first_at, last_at FROM scan_daily WHERE code_id = ? ORDER BY day DESC',
    codeId,
  );
  const sum = (list) => list.reduce((total, row) => total + Number(row.scans || 0), 0);
  const since = (days) => rows.filter((row) => row.day >= dayShift(days));
  const week = dayShift(-6);
  const month = dayShift(-29);
  const tally = (field) => {
    const map = new Map();
    for (const row of rows) {
      let parsed = {};
      try { parsed = JSON.parse(row[field] || '{}'); } catch { parsed = {}; }
      for (const [key, value] of Object.entries(parsed)) {
        map.set(key, (map.get(key) || 0) + Number(value || 0));
      }
    }
    return [...map.entries()]
      .map(([key, count]) => ({ key, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  };
  const todayRow = rows.find((row) => row.day === today);
  return {
    total: sum(rows),
    today: todayRow ? Number(todayRow.scans || 0) : 0,
    week: sum(rows.filter((row) => row.day >= week)),
    month: sum(rows.filter((row) => row.day >= month)),
    days: rows.length,
    firstAt: rows.length ? rows[rows.length - 1].first_at : '',
    lastAt: rows.length ? rows[0].last_at : '',
    devices: tally('devices'),
    sources: tally('sources'),
    recentDays: since(14).map((row) => ({ day: row.day, scans: Number(row.scans || 0) })).slice(0, 14),
  };
}

// عدد المسحات منذ لحظة: من صفوف الأيام لا من صفوف خام.
export const countScansSince = async (env, codeId, sinceIso) => {
  const day = String(sinceIso).slice(0, 10);
  const row = await one(env, 'SELECT COALESCE(SUM(scans), 0) AS n FROM scan_daily WHERE code_id = ? AND day >= ?', codeId, day);
  return Number(row?.n || 0);
};

// ---------------------------------------------------------------- الترحيل اليومي

// أقدم يوم فيه مسحة خام، لبدء الترحيل من نقطة صحيحة في أول تشغيل.
export const earliestScanDay = async (env) =>
  (await one(env, 'SELECT MIN(substr(scanned_at, 1, 10)) AS d FROM scans'))?.d ?? null;

// يجمع مسحات المدى [fromDay, toDay) في scan_daily، رمزاً و يوماً. ON CONFLICT
// يستبدل القيمة، فإعادة التنفيذ لا تضاعف العدّ، والاستبدال صحيح لأن القيمة
// تُحسب من الصفوف الخام نفسها لا من قيمة سابقة.
export async function rollupScanRange(env, fromDay, toDay) {
  await run(
    env,
    `INSERT INTO scan_daily (code_id, day, scans)
     SELECT code_id, substr(scanned_at, 1, 10) AS day, COUNT(*) FROM scans
      WHERE scanned_at >= ? AND scanned_at < ?
      GROUP BY code_id, day
     ON CONFLICT(code_id, day) DO UPDATE SET scans = excluded.scans`,
    `${fromDay}T00:00:00Z`, `${toDay}T00:00:00Z`,
  );
}

// يحذف دفعة محدودة من الصفوف الخام الأقدم من الحد، ويعيد عدد ما حُذف.
export async function pruneScansBefore(env, cutoffIso, limit = 5000) {
  const result = await env.DB.prepare(
    'DELETE FROM scans WHERE id IN (SELECT id FROM scans WHERE scanned_at < ? ORDER BY scanned_at LIMIT ?)',
  ).bind(cutoffIso, limit).run();
  return result.meta?.changes ?? 0;
}

export async function pruneRollupBefore(env, cutoffDay) {
  return (await run(env, 'DELETE FROM scan_daily WHERE day < ?', cutoffDay)).meta?.changes ?? 0;
}

// سلسلة يومية موحّدة: العدّ اليومي للأيام الخارجة من نافذة الاحتفاظ، والخام
// لما بقي داخلها. الحدّ الفاصل يمنع أي ازدواج حتى لو تأخر الحذف عن موعده.
export const scansDailySince = (env, codeId, fromDay, rawFromDay) =>
  all(
    env,
    `SELECT day, scans FROM scan_daily
      WHERE code_id = ? AND day >= ? AND day < ?
     UNION ALL
     SELECT substr(scanned_at, 1, 10) AS day, COUNT(*) AS scans FROM scans
      WHERE code_id = ? AND scanned_at >= ?
      GROUP BY day
     ORDER BY day`,
    codeId, fromDay, rawFromDay, codeId, `${rawFromDay}T00:00:00Z`,
  );

// إجمالي تاريخ الرمز كما يراه العميل: مجموع الأيام المرحّلة قبل الحد + الخام
// بعده. يساوي codes.scans_total ما لم تكن هناك مسحة ضاعت، وهو ما تتحقق منه
// الاختبارات.
export async function scanHistoryTotal(env, codeId, rawFromDay) {
  const rolled = (await one(
    env,
    'SELECT COALESCE(SUM(scans), 0) AS n FROM scan_daily WHERE code_id = ? AND day < ?',
    codeId, rawFromDay,
  ))?.n ?? 0;
  const raw = (await one(
    env,
    'SELECT COUNT(*) AS n FROM scans WHERE code_id = ? AND scanned_at >= ?',
    codeId, `${rawFromDay}T00:00:00Z`,
  ))?.n ?? 0;
  return rolled + raw;
}

export const recentScans = (env, limit = 50) =>
  all(
    env,
    `SELECT s.*, c.name AS code_name, c.slug AS code_slug, u.email AS owner_email
     FROM scans s JOIN codes c ON c.id = s.code_id JOIN users u ON u.id = c.user_id
     ORDER BY s.id DESC LIMIT ?`,
    limit,
  );

export const totalScans = async (env) => (await one(env, 'SELECT COALESCE(SUM(scans), 0) AS n FROM scan_daily'))?.n ?? 0;

export const scansSince = async (env, sinceIso) =>
  (await one(env, 'SELECT COALESCE(SUM(scans), 0) AS n FROM scan_daily WHERE day >= ?', String(sinceIso).slice(0, 10)))?.n ?? 0;

export const scansToday = (env) => scansSince(env, `${new Date().toISOString().slice(0, 10)}T00:00:00Z`);

// ---------------------------------------------------------------- إعادة التعيين

export const createReset = (env, userId, tokenHash, expiresAt) =>
  run(env, 'INSERT INTO password_resets (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
    tokenHash, userId, nowIso(), expiresAt);

export const getReset = (env, tokenHash) =>
  one(env, 'SELECT * FROM password_resets WHERE token_hash = ?', tokenHash);

export const markResetUsed = (env, tokenHash) =>
  run(env, 'UPDATE password_resets SET used_at = ? WHERE token_hash = ?', nowIso(), tokenHash);

export const deleteUserResets = (env, userId) =>
  run(env, 'DELETE FROM password_resets WHERE user_id = ?', userId);

// ---------------------------------------------------------------- طلبات الترقية

export const createPlanRequest = (env, userId, plan, note = '') =>
  run(env, "INSERT INTO plan_requests (user_id, plan, note, status, created_at) VALUES (?, ?, ?, 'pending', ?)",
    userId, plan, String(note).slice(0, 500), nowIso());

export const pendingPlanRequest = (env, userId) =>
  one(env, "SELECT * FROM plan_requests WHERE user_id = ? AND status = 'pending' ORDER BY id DESC LIMIT 1", userId);

// آخر طلب حُسم لصاحب الحساب: صفحة الحساب تحتاجه لتقول «رُفض» بصراحة،
// وليعرف أنه يستطيع إرسال طلب جديد بدل أن يظن الباب مغلقاً.
export const lastResolvedPlanRequest = (env, userId) =>
  one(env, "SELECT * FROM plan_requests WHERE user_id = ? AND status != 'pending' ORDER BY id DESC LIMIT 1", userId);

export async function listPlanRequests(env, status = 'pending', limit = 100) {
  if (status === 'all') {
    return all(env,
      `SELECT r.*, u.email AS user_email FROM plan_requests r JOIN users u ON u.id = r.user_id
       ORDER BY r.id DESC LIMIT ?`, limit);
  }
  return all(env,
    `SELECT r.*, u.email AS user_email FROM plan_requests r JOIN users u ON u.id = r.user_id
     WHERE r.status = ? ORDER BY r.id DESC LIMIT ?`, status, limit);
}

export const getPlanRequest = (env, id) => one(env, 'SELECT * FROM plan_requests WHERE id = ?', id);

export const resolvePlanRequest = (env, id, status, resolvedBy) =>
  run(env, 'UPDATE plan_requests SET status = ?, resolved_at = ?, resolved_by = ? WHERE id = ?',
    status, nowIso(), resolvedBy, id);

// ---------------------------------------------------------------- صندوق البريد

export const addOutbox = (env, to, subject, body) =>
  run(env, 'INSERT INTO outbox (created_at, to_email, subject, body) VALUES (?, ?, ?, ?)',
    nowIso(), to, subject, body);

export const listOutbox = (env, limit = 50) =>
  all(env, 'SELECT * FROM outbox ORDER BY id DESC LIMIT ?', limit);

// ---------------------------------------------------------------- التسعير والخطط

export const listPlans = (env) =>
  all(env, 'SELECT * FROM plans ORDER BY sort_order ASC, key ASC');

export const getPlan = (env, key) => one(env, 'SELECT * FROM plans WHERE key = ?', key);

// عدد المستخدمين على خطة: الحذف يُرفض بهذا الرقم، فلا تُحذف خطة من تحت عميل.
export async function countUsersOnPlan(env, key) {
  const row = await one(env, 'SELECT count(*) AS n FROM users WHERE plan = ?', key);
  return Number(row?.n || 0);
}

export async function deletePlan(env, key) {
  await run(env, 'DELETE FROM plans WHERE key = ?', key);
}


// زرع السلّم المعتمد مرة واحدة فقط: الجدول الفارغ يُزرع، والجدول الذي فيه أي
// صف لا يُمسّ. هذا ما يجعل فتح الشاشة مرتين، أو نشراً جديداً، لا يكرر الخطط
// ولا يكتب فوق سعر عدّله المشغّل.
//
// المزايا المزروعة هي ما يعمل فعلاً: عدد الرموز، وعدد الأصناف، وعدد الصور.
// «نطاق مخصّص» و«حماية بكلمة» و«API» و«مقاعد» ليست مبنية، فلا تُذكر كمتاحة.
const SEED_TIERS = [
  {
    key: 'free', name_ar: 'المجانية', name_en: 'Free',
    blurb_ar: 'للتجربة والاستخدام الشخصي.', blurb_en: 'For trying things out and personal use.',
    price_monthly: 0, price_annual: 0, sort_order: 1,
    limits: { codes: 3, items: 10, photos: 0 },
    features: ['حتى 3 رموز', 'حتى 10 أصناف', 'بلا صور', 'الأنواع الستة كلها', 'عدّاد مسحات ولوحة تحكم', 'تنزيل PNG و SVG'],
    features_en: ['Up to 3 codes', 'Up to 10 items', 'No photo uploads', 'All six code types', 'Scan counts and a dashboard', 'PNG and SVG downloads'],
  },
  {
    key: 'starter', name_ar: 'البداية', name_en: 'Starter',
    blurb_ar: 'لمشروع صغير يبدأ الآن.', blurb_en: 'For a small project getting started.',
    price_monthly: 3, price_annual: 27, sort_order: 2,
    limits: { codes: 25, items: 100, photos: 100 },
    features: ['حتى 25 رمزاً', 'حتى 100 صنف', 'حتى 100 صورة', 'كل مزايا الخطة المجانية'],
    features_en: ['Up to 25 codes', 'Up to 100 items', 'Up to 100 photos', 'Everything in Free'],
  },
  {
    key: 'pro', name_ar: 'الاحترافية', name_en: 'Pro',
    blurb_ar: 'للمطاعم والمتاجر والحملات.', blurb_en: 'For restaurants, shops and campaigns.',
    price_monthly: 7, price_annual: 63, sort_order: 3,
    limits: { codes: 100, items: -1, photos: 1000 },
    features: ['حتى 100 رمز', 'أصناف بلا حد', 'حتى 1000 صورة', 'كل مزايا خطة البداية'],
    features_en: ['Up to 100 codes', 'Unlimited items', 'Up to 1,000 photos', 'Everything in Starter'],
  },
  {
    key: 'business', name_ar: 'الأعمال', name_en: 'Business',
    blurb_ar: 'لفريق أو عدة فروع.', blurb_en: 'For a team or several branches.',
    price_monthly: 19, price_annual: 171, sort_order: 4,
    limits: { codes: 500, items: -1, photos: 5000 },
    features: ['حتى 500 رمز', 'أصناف بلا حد', 'حتى 5000 صورة', 'كل مزايا الخطة الاحترافية'],
    features_en: ['Up to 500 codes', 'Unlimited items', 'Up to 5,000 photos', 'Everything in Pro'],
  },
];

export async function seedPlans(env) {
  const existing = await one(env, 'SELECT count(*) AS n FROM plans');
  if (Number(existing?.n || 0) > 0) return false;
  const now = nowIso();
  for (const row of SEED_TIERS) {
    await run(
      env,
      `INSERT INTO plans (key, name_ar, name_en, blurb_ar, blurb_en, price_monthly, price_annual,
        currency, limits_json, features_json, features_en_json, terms_ar, terms_en,
        is_active, is_custom, sort_order, seeded_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'USD', ?, ?, ?, '', '', 1, 0, ?, ?, ?, ?)`,
      row.key, row.name_ar, row.name_en, row.blurb_ar, row.blurb_en,
      row.price_monthly, row.price_annual,
      JSON.stringify(row.limits), JSON.stringify(row.features), JSON.stringify(row.features_en),
      row.sort_order, now, now, now,
    );
  }
  return true;
}

export async function savePlan(env, plan) {
  const now = nowIso();
  await run(
    env,
    `INSERT INTO plans (key, name_ar, name_en, price_monthly, price_annual, currency,
                        limits_json, features_json, features_en_json, blurb_ar, blurb_en,
                        terms_ar, terms_en, scans, analytics_days, seats, domains,
                        is_active, is_custom, featured, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET
       name_ar = excluded.name_ar, name_en = excluded.name_en,
       price_monthly = excluded.price_monthly, price_annual = excluded.price_annual,
       currency = excluded.currency, limits_json = excluded.limits_json,
       features_json = excluded.features_json, features_en_json = excluded.features_en_json,
       blurb_ar = excluded.blurb_ar, blurb_en = excluded.blurb_en,
       terms_ar = excluded.terms_ar, terms_en = excluded.terms_en,
       scans = excluded.scans, analytics_days = excluded.analytics_days,
       seats = excluded.seats, domains = excluded.domains,
       is_active = excluded.is_active,
       is_custom = excluded.is_custom, featured = excluded.featured, sort_order = excluded.sort_order,
       updated_at = excluded.updated_at`,
    plan.key, plan.name_ar, plan.name_en, plan.price_monthly, plan.price_annual, plan.currency,
    JSON.stringify(plan.limits || {}), JSON.stringify(plan.features || []),
    JSON.stringify(plan.features_en || []), plan.blurb_ar || '', plan.blurb_en || '',
    plan.terms_ar || '', plan.terms_en || '',
    // أعمدة الحصص: -1 تعني بلا حد، وهي لغة quote.js نفسها.
    Number(plan.scans ?? 5000), Number(plan.analytics_days ?? 30),
    Number(plan.seats ?? 1), Number(plan.domains ?? 0),
    plan.is_active ? 1 : 0, plan.is_custom ? 1 : 0, plan.featured ? 1 : 0, plan.sort_order || 0, now, now,
  );
}

export const listDiscounts = (env) => all(env, 'SELECT * FROM discounts ORDER BY id DESC');

export const listCoupons = (env) => all(env, 'SELECT * FROM coupons ORDER BY id DESC');

export const getCouponByCode = (env, code) =>
  one(env, 'SELECT * FROM coupons WHERE code = ?', String(code || '').toUpperCase());

export const countCouponUses = async (env, couponId, userId) =>
  (await one(env,
    'SELECT COUNT(*) AS n FROM coupon_redemptions WHERE coupon_id = ? AND user_id = ?',
    couponId, userId))?.n ?? 0;

export const recordRedemption = (env, { couponId, userId, planKey, amountCents }) =>
  run(env,
    `INSERT INTO coupon_redemptions (coupon_id, user_id, plan_key, amount_cents, used_at)
     VALUES (?, ?, ?, ?, ?)`,
    couponId, userId, planKey, amountCents, nowIso());

export const bumpCouponUse = (env, couponId) =>
  run(env, 'UPDATE coupons SET used_count = used_count + 1 WHERE id = ?', couponId);

export const listCustomRequests = (env, status = null) => (status
  ? all(env, 'SELECT * FROM custom_requests WHERE status = ? ORDER BY id DESC LIMIT 200', status)
  : all(env, 'SELECT * FROM custom_requests ORDER BY id DESC LIMIT 200'));

export const createCustomRequest = (env, request) =>
  run(env,
    `INSERT INTO custom_requests (ref, name, business, need, note, email, user_id, ip_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    request.ref, request.name, request.business, request.need, request.note,
    request.email, request.userId || null, request.ipHash || '', nowIso());

export const setCustomRequestStatus = (env, id, status, handledBy) =>
  run(env, 'UPDATE custom_requests SET status = ?, handled_at = ?, handled_by = ? WHERE id = ?',
    status, nowIso(), handledBy, id);

// سجل تدقيق منظّم: قبل وبعد كقيم JSON، لا جملة وصفية، ليصح الرجوع عن التغيير.
export function auditChange(env, actor, { action, entity, entityId, before = null, after = null }) {
  return run(
    env,
    `INSERT INTO audit_log (created_at, actor_id, actor_email, action, target, detail,
                            entity, entity_id, before_json, after_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    nowIso(), actor?.id ?? null, actor?.email ?? '', action,
    `${entity}:${entityId}`, '', entity, String(entityId),
    before === null ? '' : JSON.stringify(before),
    after === null ? '' : JSON.stringify(after),
  );
}

// ---------------------------------------------------------------- المحتوى ثنائي اللغة

// قراءة المحتوى لا تُسقط صفحة: قاعدة لم تُهاجَر بعد تعني نصاً افتراضياً،
// لا خطأ 500 في لوحة الإدارة.
export async function listContent(env) {
  try {
    return await all(env, 'SELECT * FROM content ORDER BY key ASC');
  } catch {
    return [];
  }
}

// النصوص تُقرأ في كل فتحة صفحة عامة، وكانت رحلة D1 ثانية متتالية بعد قراءة
// الرمز (رحلة كاملة لكل زائر). كاش ١٥ ثانية ككاش قائمة الحجب نفسه: أسوأ حالة
// أن يتأخر نص عدّله المشرف ١٥ ثانية. والكتابة تُبطل الكاش في العازل الذي كتب.
let contentCache = { at: 0, rows: null };

export async function listContentCached(env) {
  const now = Date.now();
  if (contentCache.rows && now - contentCache.at < CACHE_TTL_MS) return contentCache.rows;
  const rows = await listContent(env);
  contentCache = { at: now, rows };
  return rows;
}

export function invalidateContentCache() {
  contentCache = { at: 0, rows: null };
}

export const getContentRow = (env, key) => one(env, 'SELECT * FROM content WHERE key = ?', key);

export function setContent(env, key, valueAr, valueEn) {
  invalidateContentCache();
  return run(
    env,
    `INSERT INTO content (key, value_ar, value_en, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value_ar = excluded.value_ar,
       value_en = excluded.value_en, updated_at = excluded.updated_at`,
    key, String(valueAr ?? ''), String(valueEn ?? ''), nowIso(),
  );
}

export async function listFooterLinks(env) {
  try {
    return await all(env, 'SELECT * FROM footer_links ORDER BY sort_order ASC, id ASC');
  } catch {
    return [];
  }
}

export function saveFooterLink(env, { id = null, labelAr = '', labelEn = '', url = '', sortOrder = 0, isActive = 1 }) {
  if (id) {
    return run(
      env,
      'UPDATE footer_links SET label_ar = ?, label_en = ?, url = ?, sort_order = ?, is_active = ? WHERE id = ?',
      labelAr, labelEn, url, sortOrder, isActive ? 1 : 0, id,
    );
  }
  return run(
    env,
    'INSERT INTO footer_links (label_ar, label_en, url, sort_order, is_active) VALUES (?, ?, ?, ?, ?)',
    labelAr, labelEn, url, sortOrder, isActive ? 1 : 0,
  );
}

export const deleteFooterLink = (env, id) => run(env, 'DELETE FROM footer_links WHERE id = ?', id);

// ---------------------------------------------------------------- سجل التدقيق

export const audit = (env, actor, action, target = '', detail = '', ipHash = '') =>
  run(env,
    `INSERT INTO audit_log (created_at, actor_id, actor_email, action, target, detail, ip_hash)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    nowIso(), actor?.id ?? null, actor?.email ?? '', action, String(target).slice(0, 200),
    String(detail).slice(0, 500), ipHash);

export const listAudit = (env, limit = 100) =>
  all(env, 'SELECT * FROM audit_log ORDER BY id DESC LIMIT ?', limit);

// نفس القراءة مع فلتر الإجراء: صفحة السجل كانت تعرض الكل، والتصدير كان يتجاهل
// الفلتر أصلاً فيخرج ٤٠١ سطراً في الحالتين. الفلتر الآن في الاستعلام نفسه،
// فتقرأ الصفحة والملف نفس المجموعة.
export const listAuditByAction = (env, action = '', limit = 100) =>
  (action
    ? all(env, 'SELECT * FROM audit_log WHERE action = ? ORDER BY id DESC LIMIT ?', action, limit)
    : listAudit(env, limit));

// ---------------------------------------------------------------- الحد من المحاولات

// عدّاد نافذة زمنية في D1: يعمل عبر نسخ الـ Worker المختلفة، بخلاف عدّاد في الذاكرة.
export async function rateLimit(env, key, limit, windowSeconds) {
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - windowSeconds;
  // تنظيف كسول: صف انتهت نافذته لا معنى لإبقائه. يُحذف قبل الكتابة كي لا ينمو
  // الجدول صفاً لكل عنوان يزور /p/ إلى الأبد.
  await run(env, 'DELETE FROM rate_limits WHERE key = ? AND window_start < ?', key, windowStart);
  const row = await one(
    env,
    `INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN window_start < ? THEN 1 ELSE count + 1 END,
       window_start = CASE WHEN window_start < ? THEN ? ELSE window_start END
     RETURNING count`,
    key, now, windowStart, windowStart, now,
  );
  const count = row?.count ?? 1;
  return { allowed: count <= limit, count };
}

// تنظيف جدول النوافذ في الصيانة اليومية: كل صف أقدم من ساعة انتهت نافذته.
export const purgeRateLimits = async (env, olderThanSeconds = 3600) => {
  const cutoff = Math.floor(Date.now() / 1000) - olderThanSeconds;
  const res = await run(env, 'DELETE FROM rate_limits WHERE window_start < ?', cutoff);
  return res?.meta?.changes ?? 0;
};

// نسخة ساخنة لمسار الصفحات العامة: جملة واحدة بلا حذف كسول، لأن كل جملة
// إضافية إلى D1 تُضاف إلى زمن فتح صفحة المنيو. تنظيف الجدول يقوم به المؤقت.
export async function rateLimitFast(env, key, limit, windowSeconds) {
  const now = Math.floor(Date.now() / 1000);
  const windowStart = now - windowSeconds;
  const row = await one(
    env,
    `INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN window_start < ? THEN 1 ELSE count + 1 END,
       window_start = CASE WHEN window_start < ? THEN ? ELSE window_start END
     RETURNING count`,
    key, now, windowStart, windowStart, now,
  );
  const count = row?.count ?? 1;
  return { allowed: count <= limit, count, windowSeconds };
}

// تصفير عدّاد نافذة (مثلاً بعد دخول ناجح) كي لا يبقى عقاب على محاولات سابقة.
export const clearRateLimit = (env, key) =>
  run(env, 'DELETE FROM rate_limits WHERE key = ?', key);

// ---------------------------------------------------------------- الإعدادات

export async function getSetting(env, key) {
  return (await one(env, 'SELECT value FROM settings WHERE key = ?', key))?.value ?? null;
}

// آخر سطر تدقيق لكل مفتاح إعداد: صفحة الإعدادات تقول من غيّر ومتى، وإلا
// صار «مطفأ مؤقتاً» لغزاً.
export async function lastSettingAudit(env) {
  const rows = await all(env,
    `SELECT target, action, actor_email, created_at FROM audit_log
      WHERE target LIKE 'setting:%' ORDER BY id DESC LIMIT 300`);
  const map = {};
  for (const row of rows) {
    const key = String(row.target || '').slice('setting:'.length);
    if (key && !(key in map)) map[key] = row;
  }
  return map;
}

export async function setSetting(env, key, value) {
  await run(env, 'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = ?',
    key, value, value);
  settingsCache = { at: 0, map: null };
}

// قراءة إعداد عبر الكاش: مسار المسح يقرأ مفتاح صفحة التحذير في كل مسحة،
// والمفتاح يتغير بقرار إداري نادر.
export async function getSettingCached(env, key) {
  const now = Date.now();
  const fresh = settingsCache.map && now - settingsCache.at < CACHE_TTL_MS;
  if (fresh && key in settingsCache.map) return settingsCache.map[key];
  const value = await getSetting(env, key);
  const map = fresh ? settingsCache.map : {};
  map[key] = value;
  settingsCache = { at: now, map };
  return value;
}

// سر تثبيت عشوائي يُخزَّن مرة واحدة في قاعدة البيانات، ويُستخدم لِبصمات IP.
export async function ipPepper(env) {
  // كان getSetting بلا كاش: استعلام في كل فتحة صفحة لأجل سرّ لا يتغيّر إلا بقرار
  // إداري. المفتاح نفسه يمرّ الآن على كاش الإعدادات القصير.
  let value = await getSettingCached(env, 'ip_pepper');
  if (!value) {
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    value = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
    await setSetting(env, 'ip_pepper', value);
  }
  return value;
}

// ---------------------------------------------------------------- البلاغات

// البلاغ وعدّاد المعلّق على الرمز في دفعة واحدة: إما يُكتبان معاً أو لا يُكتبان،
// فلا يفترق العدّاد عن جدول البلاغات، ولا يحتاج مسار الزيارة استعلاماً لحسابه.
export async function createAbuseReport(env, report) {
  const statements = [
    env.DB.prepare(
      `INSERT INTO abuse_reports
         (ref, code_id, slug, destination, category, description, reporter_email, status, created_at, ip_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`)
      .bind(report.ref, report.codeId ?? null, String(report.slug || '').slice(0, 200),
        String(report.destination || '').slice(0, 2000), report.category,
        String(report.description || '').slice(0, 1000),
        String(report.reporterEmail || '').slice(0, 200), nowIso(),
        String(report.ipHash || '').slice(0, 64)),
  ];
  if (report.codeId) {
    statements.push(env.DB.prepare(
      'UPDATE codes SET reports_pending = reports_pending + 1 WHERE id = ?').bind(report.codeId));
  }
  const results = await env.DB.batch(statements);
  return results[0];
}

export const setReporterNotice = (env, ref, { status, providerId = '' }) =>
  run(env,
    `UPDATE abuse_reports SET reporter_notify_status = ?, reporter_notify_id = ?, reporter_notify_at = ? WHERE ref = ?`,
    String(status).slice(0, 20), String(providerId || '').slice(0, 80), nowIso(), ref);

export const getAbuseReport = (env, id) => one(env, 'SELECT * FROM abuse_reports WHERE id = ?', id);

export const getAbuseReportByRef = (env, ref) =>
  one(env, 'SELECT * FROM abuse_reports WHERE ref = ?', ref);

// الطابور يجلب مع البلاغ ما يحتاجه المالك للحكم: الرمز ووجهته ومسحاته،
// وصاحب الرمز وحالته، وعدد البلاغات السابقة على الحساب نفسه.
export async function listAbuseReports(env, status = 'open', limit = 100) {
  const where = status === 'all' ? '' : 'WHERE r.status = ?';
  const params = status === 'all' ? [limit] : [status, limit];
  return all(env,
    `SELECT r.*, c.name AS code_name, c.slug AS code_slug, c.scans_total AS code_scans,
            c.is_active AS code_active, c.enforce_action_id AS code_enforced,
            u.id AS owner_id, u.email AS owner_email, u.status AS owner_status,
            (SELECT COUNT(*) FROM abuse_reports r2 JOIN codes c2 ON c2.id = r2.code_id
              WHERE c2.user_id = u.id AND r2.status != 'dismissed') AS owner_report_count
     FROM abuse_reports r
     LEFT JOIN codes c ON c.id = r.code_id
     LEFT JOIN users u ON u.id = c.user_id
     ${where}
     ORDER BY r.id DESC LIMIT ?`,
    ...params);
}

export const countOpenReports = async (env) =>
  (await one(env, "SELECT COUNT(*) AS n FROM abuse_reports WHERE status = 'open'"))?.n ?? 0;

// الحسم والعدّاد في دفعة واحدة، وبالترتيب: النقص أولاً لأنه يقرأ حالة البلاغ
// قبل أن تتغيّر. النقص مشروط بأن يكون البلاغ مفتوحاً، فحسم بلاغ محسوم مرتين
// لا ينقص العدّاد مرتين، ولا ينزل تحت الصفر.
// درجة البلاغ يضبطها الأدمن عند القرار لا المبلّغ: التصنيف الذي يختاره المبلّغ
// ادعاء، والدرجة حكم. تُخزَّن على صف البلاغ وتُقرأ في السجل والطابور.
export const setReportSeverity = (env, id, severity) =>
  run(env, 'UPDATE abuse_reports SET severity = ?, reviewed_at = ? WHERE id = ?', severity, nowIso(), id);

export async function resolveAbuseReport(env, id, status, resolvedBy, note = '') {
  await env.DB.batch([
    env.DB.prepare(
      `UPDATE codes SET reports_pending = MAX(reports_pending - 1, 0)
        WHERE id = (SELECT code_id FROM abuse_reports WHERE id = ? AND status = 'open' AND code_id IS NOT NULL)`)
      .bind(id),
    env.DB.prepare(
      'UPDATE abuse_reports SET status = ?, resolved_at = ?, resolved_by = ?, resolution_note = ? WHERE id = ?')
      .bind(status, nowIso(), resolvedBy ?? null, String(note).slice(0, 500), id),
  ]);
}

// ---------------------------------------------------------------- قرارات الإدارة

// قرار واحد لكل إجراء: لا صف يُعدَّل ولا يُحذف، وتصحيح القرار يكون بقرار عكسي
// يشير إليه. الجدول هو المرجع الذي يشرح لماذا توقف رمز، بعد أن كان السبب
// يعيش في تعليق شيفرة.
export async function recordModerationAction(env, action) {
  const result = await run(
    env,
    `INSERT INTO moderation_actions
       (ref, target_type, target_id, action, reason_code, reason_ar, reason_en, final,
        report_ref, appeal_ref, actor_id, actor_email, created_at, ip_hash,
        reverses_action_id, destination_snapshot, slug_snapshot, owner_id_snapshot)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    String(action.ref || '').slice(0, 20),
    String(action.targetType || '').slice(0, 12),
    Number(action.targetId) || 0,
    String(action.action || '').slice(0, 40),
    String(action.reasonCode || '').slice(0, 40),
    String(action.reasonAr || '').slice(0, 300),
    String(action.reasonEn || '').slice(0, 300),
    action.final ? 1 : 0,
    String(action.reportRef || '').slice(0, 20),
    String(action.appealRef || '').slice(0, 20),
    action.actor?.id ?? null,
    action.actor?.email ?? '',
    nowIso(),
    String(action.ipHash || '').slice(0, 64),
    action.reversesActionId ?? null,
    String(action.destinationSnapshot || '').slice(0, 2000),
    String(action.slugSnapshot || '').slice(0, 40),
    action.ownerIdSnapshot ?? null,
  );
  return Number(result?.meta?.last_row_id || 0);
}

export const getModerationAction = (env, id) =>
  one(env, 'SELECT * FROM moderation_actions WHERE id = ?', id);

export const listModerationActions = (env, limit = 100) =>
  all(env, 'SELECT * FROM moderation_actions ORDER BY id DESC LIMIT ?', limit);

// فرض القرار: is_active يبقى عمود التقديم الوحيد (فلا تُلمس مسارات /r و/p)،
// و paused_reason = 'enforced' هو ما يميّز الإيقاف الإداري عن إيقاف الخطة وعن
// إيقاف صاحب الرمز في كل صفحة تقرأ السبب. حالة الرمز قبل القرار تُحفظ كي
// يعيده رفع القرار إلى ما كان عليه، لا إلى "منشور" دائماً.
export const lockCode = (env, codeId, actionId, { prevActive = 0, prevReason = '' } = {}) =>
  run(
    env,
    `UPDATE codes SET is_active = 0, paused_reason = 'enforced',
            enforce_action_id = ?, enforce_at = ?, enforce_prev_active = ?, enforce_prev_reason = ?,
            updated_at = ?
      WHERE id = ?`,
    actionId, nowIso(), prevActive ? 1 : 0, String(prevReason || '').slice(0, 40), nowIso(), codeId,
  );

// الرفع: يعيد الرمز منشوراً فقط إن كان منشوراً قبل القرار، وإن بقي ضمن حدّ
// خطته وحسابه نشط. غير ذلك يبقى موقوفاً بسببه الحقيقي (الخطة أو صاحبه).
export const unlockCode = (env, codeId, { restore }) =>
  run(
    env,
    `UPDATE codes SET enforce_action_id = NULL, enforce_at = '', enforce_final = 0,
            enforce_prev_active = 0, enforce_prev_reason = '',
            is_active = ?, paused_reason = ?, updated_at = ?
      WHERE id = ?`,
    restore ? 1 : 0, restore ? '' : 'disabled', nowIso(), codeId,
  );

// ---------------------------------------------------------------- قائمة الحجب

// كاش داخل العازل: قائمة الحجب والإعدادات تُقرأ في كل زيارة عامة وتتغير نادراً.
// العمر قصير (١٥ ثانية) كي لا يبقى تغيير إداري حبيس عازل، والكتابة تُبطل الكاش
// في العازل الذي كتب. لا تُخزَّن هنا بيانات مستخدم ولا جلسات.
const CACHE_TTL_MS = 15000;
let blockCache = { at: 0, rows: null };
let settingsCache = { at: 0, map: null };

export const listBlocklist = (env) => all(env, 'SELECT * FROM blocklist ORDER BY id DESC');

export async function listBlocklistCached(env) {
  const now = Date.now();
  if (blockCache.rows && now - blockCache.at < CACHE_TTL_MS) return blockCache.rows;
  const rows = await listBlocklist(env);
  blockCache = { at: now, rows };
  return rows;
}

export const getBlockEntry = (env, id) => one(env, 'SELECT * FROM blocklist WHERE id = ?', id);

export async function addBlockEntry(env, { pattern, kind, note = '', createdBy = null }) {
  const result = await run(
    env,
    'INSERT INTO blocklist (pattern, kind, note, created_at, created_by) VALUES (?, ?, ?, ?, ?)',
    pattern, kind, String(note).slice(0, 300), nowIso(), createdBy,
  );
  blockCache = { at: 0, rows: null };
  return result;
}

export async function deleteBlockEntry(env, id) {
  const result = await run(env, 'DELETE FROM blocklist WHERE id = ?', id);
  blockCache = { at: 0, rows: null };
  return result;
}

// ---------------------------------------------------------------- وجهات الحساب

// تُستخدم لمعرفة هل مضيف الوجهة مألوف لهذا الحساب، في صفحة التحذير.
export const ownerDestinations = (env, userId, excludeCodeId) =>
  all(env,
    'SELECT id, destination FROM codes WHERE user_id = ? AND id != ? AND destination != \'\'',
    userId, excludeCodeId ?? 0);

// ---------------------------------------------------------------- إشعارات المشترك والتظلّم

// الملاحظة الداخلية تُخزَّن هنا ولا تُقرأ في أي عرض للمشترك: القوائم أدناه
// لا تختار العمود أصلاً، فلا يمكن أن تتسرّب بخطأ في القالب.
export const addNotice = (env, n) =>
  run(env,
    `INSERT INTO account_notices (user_id, code_id, kind, title_ar, title_en, body_ar, body_en, action_href, internal_note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    Number(n.userId) || 0, n.codeId ?? null, String(n.kind || 'code_paused'),
    String(n.titleAr || ''), String(n.titleEn || ''),
    String(n.bodyAr || ''), String(n.bodyEn || ''),
    String(n.actionHref || ''), String(n.internalNote || ''), nowIso());

export const listNotices = (env, userId) =>
  all(env,
    `SELECT id, kind, title_ar, title_en, body_ar, body_en, action_href, read_at, created_at
       FROM account_notices WHERE user_id = ? ORDER BY id DESC LIMIT 20`, userId);

export const countUnreadNotices = (env, userId) =>
  one(env, "SELECT COUNT(*) AS n FROM account_notices WHERE user_id = ? AND read_at = ''", userId);

export const markNoticeRead = (env, id, userId) =>
  run(env, "UPDATE account_notices SET read_at = ? WHERE id = ? AND user_id = ?", nowIso(), id, userId);

export const addAppeal = (env, a) =>
  run(env,
    `INSERT INTO appeals (ref, user_id, code_id, notice_id, slug, message, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'open', ?)`,
    String(a.ref), Number(a.userId) || 0, a.codeId ?? null, a.noticeId ?? null,
    String(a.slug || ''), String(a.message || '').slice(0, 2000), nowIso());

export const getAppealByRef = (env, ref) => one(env, 'SELECT * FROM appeals WHERE ref = ?', ref);
export const listAppealsForUser = (env, userId) =>
  all(env, 'SELECT ref, slug, status, decision, created_at FROM appeals WHERE user_id = ? ORDER BY id DESC LIMIT 20', userId);

export const listAppeals = (env, limit = 30) =>
  all(env,
    `SELECT a.id, a.ref, a.slug, a.message, a.status, a.decision, a.created_at, a.user_id, a.code_id,
            u.email AS user_email, c.is_active AS code_active, c.enforce_action_id
       FROM appeals a
       LEFT JOIN users u ON u.id = a.user_id
       LEFT JOIN codes c ON c.id = a.code_id
      ORDER BY (a.status = 'open') DESC, a.id DESC LIMIT ?`, limit);

export const decideAppeal = (env, id, { status, decision, adminId }) =>
  run(env, 'UPDATE appeals SET status = ?, decision = ?, decided_at = ?, decided_by = ? WHERE id = ?',
    status, String(decision || '').slice(0, 300), nowIso(), adminId, id);

export const getAppeal = (env, id) => one(env, 'SELECT * FROM appeals WHERE id = ?', id);

// ---------------------------------------------------------------- الدعم

export const addTicket = (env, t) =>
  run(env,
    `INSERT INTO support_tickets (ref, user_id, email, subject, message, status, created_at)
     VALUES (?, ?, ?, ?, ?, 'open', ?)`,
    String(t.ref), t.userId ?? null, String(t.email || ''), String(t.subject || '').slice(0, 160),
    String(t.message || '').slice(0, 4000), nowIso());

export const listTicketsForUser = (env, userId) =>
  all(env, 'SELECT ref, subject, status, reply, replied_at, created_at FROM support_tickets WHERE user_id = ? ORDER BY id DESC LIMIT 20', userId);

export const listTickets = (env, limit = 30) =>
  all(env,
    `SELECT t.id, t.ref, t.email, t.subject, t.message, t.status, t.reply, t.created_at,
            u.email AS user_email
       FROM support_tickets t LEFT JOIN users u ON u.id = t.user_id
      ORDER BY (t.status = 'open') DESC, t.id DESC LIMIT ?`, limit);

export const getTicket = (env, id) => one(env, 'SELECT * FROM support_tickets WHERE id = ?', id);

export const replyTicket = (env, id, { reply, status, adminId }) =>
  run(env, 'UPDATE support_tickets SET reply = ?, status = ?, replied_at = ?, replied_by = ? WHERE id = ?',
    String(reply || '').slice(0, 4000), status, nowIso(), adminId, id);
