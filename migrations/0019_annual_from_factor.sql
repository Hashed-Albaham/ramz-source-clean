-- السعر السنوي يُحسب من المعامل (تسعة أشهر، أي ثلاثة أشهر مجاناً) لا يُكتب يدوياً.
-- الصفوف القائمة كانت تحمل ×10، فتُصحَّح هنا مرة واحدة.
UPDATE plans SET price_annual = CAST(price_monthly * 9 AS INTEGER) WHERE price_monthly > 0;
