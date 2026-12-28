// ذاكرة الحافة لرمز واحد: تُقرأ في مسار /r/ بدل قراءة D1 في كل مسحة.
//
// الإبطال فوري عند تعديل الرمز أو إيقافه أو حذفه: يُحذف المفتاح من ذاكرة
// المركز نفسه، وعمر النسخة دقيقة واحدة كحد أقصى، فلا يبقى رمز موقوف يعمل
// طويلاً حتى لو نُفّذ الإبطال في مركز آخر غير الذي يخدم الزائر.
//
// لا تُخزَّن هنا عدّادات المسحات: تلك تُحدَّث في الصف نفسه بـ id، فليست
// بحاجة إلى قراءة.

const TTL_SECONDS = 60;

const keyFor = (slug) => `https://ramz.page/__edge/code/${slug}`;

/** يقرأ رمزاً من ذاكرة الحافة، أو من القاعدة عند الغياب ثم يخزّنه. */
export async function edgeCode(env, slug, loader) {
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const key = keyFor(slug);
  if (cache) {
    try {
      const hit = await cache.match(key);
      if (hit) return await hit.json();
    } catch {
      // ذاكرة غير متاحة: نكمل إلى القاعدة.
    }
  }
  const code = await loader();
  if (code && cache) {
    try {
      await cache.put(key, new Response(JSON.stringify(code), {
        headers: { 'content-type': 'application/json', 'cache-control': `max-age=${TTL_SECONDS}` },
      }));
    } catch {
      // فشل التخزين لا يُسقط الطلب.
    }
  }
  return code;
}

/** يبطل النسخة المخزّنة لرمز بعد أي تعديل عليه. */
export async function purgeEdgeCode(env, slug) {
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  if (!cache || !slug) return false;
  try {
    return await cache.delete(keyFor(slug));
  } catch {
    return false;
  }
}
