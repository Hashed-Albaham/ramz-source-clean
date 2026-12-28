// قواعد التصميم: ما يُقبل وما يُرفض قبل الحفظ.
//
// رمز جميل لا يُقرأ أسوأ من رمز عادي. لذلك تُرفض التصميمات التي تُفقد الماسح
// القدرة على القراءة، ورسالة الرفض تسمّي القاعدة التي فشلت، لا "تصميم غير صالح".

export const DESIGN_SIZES = [1024, 2048, 4096];
export const DEFAULT_DESIGN_SIZE = 2048;

// القياس المطبوع: 300 نقطة في البوصة، والبوصة ٢٫٥٤ سم.
export function printSizeCm(pixels, dpi = 300) {
  return Math.round(((pixels / dpi) * 2.54) * 100) / 100;
}

// مسافة القراءة المريحة: قاعدة عملية، قرابة ١٠ أضعاف أصغر ضلع مطبوع.
export function readingDistanceCm(pixels, dpi = 300) {
  return Math.round(printSizeCm(pixels, dpi) * 10);
}

function channel(value) {
  const v = value / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex) {
  const clean = String(hex || '').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(foreground, background) {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  if (a === null || b === null) return null;
  const light = Math.max(a, b);
  const dark = Math.min(a, b);
  return Math.round(((light + 0.05) / (dark + 0.05)) * 100) / 100;
}

export const MIN_CONTRAST = 4.5;
export const MIN_QUIET_ZONE = 4;
export const MAX_LOGO_COVERAGE = 0.2;

/**
 * يفحص تصميماً ويُعيد أول قاعدة فشلت، أو null إن كان مقبولاً.
 * الرسائل بلغتين لأنها تُعرض في لوحة عربية وإنجليزية.
 */
export function designProblem(design, lang = 'ar') {
  const ar = (text) => (lang === 'en' ? text.en : text.ar);
  if (!design || typeof design !== 'object') return ar({ ar: 'لا يوجد تصميم.', en: 'No design was sent.' });

  const foreground = design.foreground || '#111827';
  const background = design.background || '#ffffff';
  const ratio = contrastRatio(foreground, background);
  if (ratio === null) {
    return ar({ ar: 'اللون غير صالح: استخدم صيغة #RRGGBB.', en: 'That colour is not valid: use #RRGGBB.' });
  }
  if (ratio < MIN_CONTRAST) {
    return ar({
      ar: `التباين بين اللونين ${ratio}:1، والحد الأدنى ${MIN_CONTRAST}:1. الرمز لن يُقرأ بثقة.`,
      en: `Contrast between those colours is ${ratio}:1, and the minimum is ${MIN_CONTRAST}:1. The code will not scan reliably.`,
    });
  }

  const quiet = Number(design.quietZone ?? MIN_QUIET_ZONE);
  if (!Number.isFinite(quiet) || quiet < MIN_QUIET_ZONE) {
    return ar({
      ar: `الهامش الأبيض ${quiet} وحدات، والحد الأدنى ${MIN_QUIET_ZONE}. الهامش هو ما يجعل الكاميرا تجد الرمز.`,
      en: `The quiet zone is ${quiet} modules, and the minimum is ${MIN_QUIET_ZONE}. That margin is what lets a camera find the code.`,
    });
  }

  const logo = Number(design.logoSize ?? 0);
  if (Number.isFinite(logo) && logo > MAX_LOGO_COVERAGE) {
    return ar({
      ar: `الشعار يغطي ${Math.round(logo * 100)}% من الرمز، والحد الأقصى ${Math.round(MAX_LOGO_COVERAGE * 100)}%.`,
      en: `The logo covers ${Math.round(logo * 100)}% of the code, and the maximum is ${Math.round(MAX_LOGO_COVERAGE * 100)}%.`,
    });
  }

  return null;
}

/** تصميم مقبول ومطبَّع، جاهز للتخزين. */
export function normalizeDesign(design) {
  return {
    foreground: design.foreground || '#111827',
    background: design.background || '#ffffff',
    dotShape: ['rounded', 'dots'].includes(design.dotShape) ? design.dotShape : 'square',
    cornerShape: design.cornerShape === 'rounded' ? 'rounded' : 'square',
    logoKey: typeof design.logoKey === 'string' ? design.logoKey.slice(0, 60) : '',
    logoSize: Math.max(0, Math.min(MAX_LOGO_COVERAGE, Number(design.logoSize) || 0)),
    quietZone: Math.max(MIN_QUIET_ZONE, Math.min(16, Number(design.quietZone) || MIN_QUIET_ZONE)),
    frameText: typeof design.frameText === 'string' ? design.frameText.slice(0, 80) : '',
    frameTextAr: typeof design.frameTextAr === 'string' ? design.frameTextAr.slice(0, 40) : '',
    frameTextEn: typeof design.frameTextEn === 'string' ? design.frameTextEn.slice(0, 40) : '',
    exportSize: DESIGN_SIZES.includes(Number(design.exportSize)) ? Number(design.exportSize) : DEFAULT_DESIGN_SIZE,
  };
}

// تحليل التصميم المحفوظ على الرمز: مصدر واحد للعرض على الصفحة وللطباعة والتنزيل.
export function designFor(code) {
  if (!code || !code.design) return null;
  let parsed;
  try {
    parsed = JSON.parse(code.design);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const hex = (value, fallback) => (/^#[0-9a-fA-F]{6}$/.test(String(value || '')) ? String(value) : fallback);
  const rgb = (value) => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16));
  const foreground = hex(parsed.foreground, '#111827');
  const background = hex(parsed.background, '#ffffff');
  return {
    background,
    foregroundRgb: rgb(foreground),
    backgroundRgb: rgb(background),
    dotShape: ['rounded', 'dots'].includes(parsed.dotShape) ? parsed.dotShape : 'square',
    frameText: typeof parsed.frameText === 'string' ? parsed.frameText : '',
    quietZone: Number(parsed.quietZone) >= 4 ? Math.min(16, Number(parsed.quietZone)) : 4,
    exportSize: [1024, 2048, 4096].includes(Number(parsed.exportSize)) ? Number(parsed.exportSize) : 2048,
    frameTextAr: typeof parsed.frameTextAr === 'string' ? parsed.frameTextAr : '',
    frameTextEn: typeof parsed.frameTextEn === 'string' ? parsed.frameTextEn : '',
    foreground,
  };
}
