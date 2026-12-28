// يولّد ملف الترحيل من src/lib/schema.js كي يبقى المخطط في مكان واحد.
// التشغيل: node scripts/build-migrations.mjs
import { writeFileSync } from 'node:fs';
import { BASE_SCHEMA, LATER_SCHEMA, ROLLUP_SCHEMA, SESSION_IDLE_SCHEMA, PRICING_SCHEMA, CODE_LANG_SCHEMA, DESIGN_SCHEMA } from '../src/lib/schema.js';

function render(statements) {
  return statements.map((statement) => `${statement.trim()};`).join('\n\n');
}

writeFileSync(
  new URL('../migrations/0001_init.sql', import.meta.url),
  `-- ترحيل 0001: المخطط الأساسي لمنصة رمز.
-- مولَّد من BASE_SCHEMA في src/lib/schema.js — مطبَّق على قاعدة الإنتاج،
-- فلا يُعاد توليده ولا يُعدَّل. الإضافات تذهب إلى ترحيل جديد.

${render(BASE_SCHEMA)}
`,
  'utf8',
);

writeFileSync(
  new URL('../migrations/0005_d1_sessions.sql', import.meta.url),
  `-- ترحيل 0005: الجلسات في D1 بدل KV.
-- السبب: KV متاح في النهاية، فكان مستخدم يسجّل الدخول ثم يُطرد في الطلب التالي.
-- مولَّد من LATER_SCHEMA في src/lib/schema.js.

${render(LATER_SCHEMA)}
`,
  'utf8',
);

writeFileSync(
  new URL('../migrations/0006_scan_rollup.sql', import.meta.url),
  `-- ترحيل 0006: ترحيل المسحات اليومي (scan_daily).
-- مولَّد من ROLLUP_SCHEMA في src/lib/schema.js.

${render(ROLLUP_SCHEMA)}
`,
  'utf8',
);

writeFileSync(
  new URL('../migrations/0007_session_idle.sql', import.meta.url),
  `-- ترحيل 0007: نافذة الخمول للجلسات. مولَّد من SESSION_IDLE_SCHEMA في src/lib/schema.js.

${render(SESSION_IDLE_SCHEMA)}
`,
  'utf8',
);

writeFileSync(
  new URL('../migrations/0008_pricing_admin.sql', import.meta.url),
  `-- ترحيل 0008: لوحة التسعير والإدارة. مولَّد من PRICING_SCHEMA في src/lib/schema.js.

${render(PRICING_SCHEMA)}
`,
  'utf8',
);

writeFileSync(
  new URL('../migrations/0009_code_lang.sql', import.meta.url),
  `-- ترحيل 0009: لغة الصفحة المستضافة لكل رمز. مولَّد من CODE_LANG_SCHEMA.

${render(CODE_LANG_SCHEMA)}
`,
  'utf8',
);

writeFileSync(
  new URL('../migrations/0010_design.sql', import.meta.url),
  `-- ترحيل 0010: تصميم الرمز ونص الإطار. مولَّد من DESIGN_SCHEMA.

${render(DESIGN_SCHEMA)}
`,
  'utf8',
);

console.log('تم تحديث 0001 و0005 و0006 و0007 و0008 و0009 و0010');

