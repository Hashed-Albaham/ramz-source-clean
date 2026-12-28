// ثوابت سياسة الخطط: أرقام واحدة تقرأها الصفحات والفحوص.
//
// لا تُكتب هذه الأرقام يدوياً في أي نص: صفحة الأسعار والشروط تقرأها من هنا،
// وفحص في الحزمة يفشل إذا اختلف النص عن الثابت. تغيير الرقم هنا يغيّر النص.

export const POLICY = {
  // مهلة بقاء الرموز تعمل بعد التخفيض أو انتهاء الاشتراك.
  graceDays: 14,
  // المهلة تُمنح مرة واحدة في السنة لكل حساب.
  graceOncePerYear: true,
  // بعدها يُوقَف الزائد عن الحد (لا يُحذف) ويعود عند الترقية.
  pauseExcessAfterGrace: true,
  // الصور: تُخفى بعد المهلة، وتبقى ملفاتها، وتُمسح بعد هذه المدة بلا اشتراك.
  photoPurgeMonths: 6,
  // لا حذف لأي رمز أو صنف في أي مرحلة.
  neverDeleteCodes: true,
};

// صياغة عربية سليمة للمدد: 14 يوماً، 6 أشهر.
export function graceLabel(locale = 'ar') {
  return locale === 'en' ? `${POLICY.graceDays} days` : `${POLICY.graceDays} يوماً`;
}

export function purgeLabel(locale = 'ar') {
  return locale === 'en' ? `${POLICY.photoPurgeMonths} months` : `${POLICY.photoPurgeMonths} أشهر`;
}

// نهاية المهلة من بدايتها.
export function graceEndIso(startIso) {
  const start = new Date(startIso);
  const end = new Date(start.getTime() + POLICY.graceDays * 24 * 60 * 60 * 1000);
  return end.toISOString();
}

// هل يُسمح بمهلة جديدة؟ مرة واحدة في السنة لكل حساب.
export function graceAvailable(lastGraceAt, nowIso) {
  if (!POLICY.graceOncePerYear) return true;
  const last = Date.parse(String(lastGraceAt || ''));
  if (!Number.isFinite(last)) return true;
  const now = Date.parse(String(nowIso || ''));
  if (!Number.isFinite(now)) return true;
  return now - last >= 365 * 24 * 60 * 60 * 1000;
}

// هل المهلة سارية الآن؟
export function graceActive(graceEndsAt, nowIso) {
  const end = Date.parse(String(graceEndsAt || ''));
  if (!Number.isFinite(end)) return false;
  const now = Date.parse(String(nowIso || ''));
  return Number.isFinite(now) && now < end;
}

// تاريخ المسح: نهاية المهلة (بداية الإخفاء) + مدة الإخفاء بالأشهر.
export function purgeAtIso(hideStartIso) {
  const start = new Date(hideStartIso);
  if (Number.isNaN(start.getTime())) return '';
  const end = new Date(start.getTime());
  end.setUTCMonth(end.getUTCMonth() + POLICY.photoPurgeMonths);
  return end.toISOString();
}

// الأيام المتبقية قبل المسح (سالب يعني استحق).
export function daysUntilPurge(hideStartIso, nowIso) {
  const at = Date.parse(purgeAtIso(hideStartIso));
  const now = Date.parse(String(nowIso || ''));
  if (!Number.isFinite(at) || !Number.isFinite(now)) return null;
  return Math.floor((at - now) / 86400000);
}
