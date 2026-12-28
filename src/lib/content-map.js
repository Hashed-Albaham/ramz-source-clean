// ربط مفاتيح المحتوى القابل للتحرير بمفاتيح كتالوج الواجهة.
//
// القاعدة: ما يكتبه المدير في لوحة المحتوى (جدول content) يفوز، والكتالوج
// يملأ ما تركه فارغاً فقط. الجدول صريح ومكتوب في مكان واحد، فإضافة نص جديد
// إلى صفحة مستضافة تعني سطراً واحداً هنا، لا تخميناً بالاسم.

import { makeT } from './i18n.js';

export const HOSTED_KEY_MAP = {
  'hosted.footer.label': 'hosted.footer.note',
  'hosted.footer.report': 'hosted.footer.report',

  'pub.menu': 'hosted.menu.title',
  'pub.menuTitle': 'hosted.menu.title',
  'pub.card': 'hosted.card.title',
  'pub.cardDesc': 'hosted.card.title',
  'pub.links': 'hosted.links.title',
  'pub.linksDesc': 'hosted.links.title',
  'pub.contact': 'hosted.vcard.title',
  'pub.vcardDesc': 'hosted.vcard.title',
  'pub.wifiDesc': 'hosted.wifi.title',
  'pub.wifiNote': 'hosted.wifi.note',

  'pub.call': 'hosted.card.call',
  'pub.email': 'hosted.card.email',
  'pub.website': 'hosted.card.website',
  'pub.phone': 'hosted.card.phone',
  'pub.address': 'hosted.vcard.address',
  'pub.note': 'hosted.vcard.note',
  'pub.saveContact': 'hosted.vcard.save',
  'pub.offlineNote': 'hosted.vcard.footnote',

  'pub.guestNetwork': 'hosted.wifi.guest',
  'pub.networkName': 'hosted.wifi.ssid',
  'pub.password': 'hosted.wifi.password',
  'pub.encryption': 'hosted.wifi.encryption',
  'pub.copy': 'hosted.wifi.copy',
  'pub.noPass': 'hosted.wifi.open',

  'pub.unavail.disabled.title': 'hosted.state.disabled.title',
  'pub.unavail.disabled.body': 'hosted.state.disabled.body',
  'pub.unavail.suspended.title': 'hosted.state.suspended.title',
  'pub.unavail.suspended.body': 'hosted.state.suspended.body',
  'pub.unavail.missing.title': 'hosted.state.missing.title',
  'pub.unavail.missing.body': 'hosted.state.missing.body',

  'hosted.state.disabled.title': 'hosted.state.disabled.title',
  'hosted.state.disabled.body': 'hosted.state.disabled.body',
  'hosted.state.suspended.title': 'hosted.state.suspended.title',
  'hosted.state.suspended.body': 'hosted.state.suspended.body',
  'hosted.state.missing.title': 'hosted.state.missing.title',
  'hosted.state.missing.body': 'hosted.state.missing.body',
};

/**
 * نص ثابت في الصفحات المستضافة: المحتوى المحفوظ أولاً، ثم الكتالوج.
 * @returns {string}
 */
export function hostedText(ctx, key, vars) {
  const mine = HOSTED_KEY_MAP[key];
  if (mine && ctx.texts && ctx.texts[mine]) return ctx.texts[mine];
  const t = ctx.t || makeT(ctx.locale || ctx.lang);
  return t(key, vars);
}

/** المترجم الجاهز لصفحة مستضافة: تستخدمه العروض بدل makeT مباشرة. */
export function hostedTranslator(ctx) {
  return (key, vars) => hostedText(ctx, key, vars);
}
