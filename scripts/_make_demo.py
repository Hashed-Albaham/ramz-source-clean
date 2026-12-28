import json

content = {
    "title": "مطعم بيت الشام",
    "subtitle": "قائمة تجريبية من رمز.page",
    "currency": "SAR",
    "sections": [
        {
            "name": "المقبلات",
            "items": [
                {"name": "حمص بالطحينة", "desc": "حمص مخفوق مع طحينة وزيت زيتون", "price": 14},
                {"name": "متبل باذنجان", "desc": "باذنجان مشوي مع لبن", "price": 15},
                {"name": "فتوش", "desc": "خضار مقطعة مع خبز محمص ودبس رمان", "price": 18},
            ],
        },
        {
            "name": "الأطباق الرئيسية",
            "items": [
                {"name": "شاورما دجاج", "desc": "مع بطاطس ومخلل", "price": 26},
                {"name": "كباب حلبي", "desc": "لحم مشوي مع أرز", "price": 38},
                {"name": "مندي لحم", "desc": "لحم مطهو ببطء مع أرز بسمتي", "price": 45},
            ],
        },
        {
            "name": "المشروبات",
            "items": [
                {"name": "شاي بالنعنع", "desc": "", "price": 8},
                {"name": "عصير ليمون", "desc": "", "price": 12},
            ],
        },
    ],
}

body = json.dumps(content, ensure_ascii=False)
sql_body = body.replace("'", "''")

sql = (
    "INSERT INTO codes (user_id, slug, name, type, destination, content, is_active, scans_total, created_at, updated_at)\n"
    "SELECT id, 'demomenu', 'قائمة تجريبية', 'menu', '', '%s', 1, 0, '2026-12-24T17:50:00Z', '2026-12-24T17:50:00Z'\n"
    "FROM users WHERE is_admin = 1 LIMIT 1\n"
    "ON CONFLICT(slug) DO UPDATE SET content = excluded.content, is_active = 1, updated_at = excluded.updated_at;\n"
    "SELECT id, slug, type, is_active FROM codes WHERE slug = 'demomenu';\n"
) % sql_body

open('/workspace/ramz-qr/scripts/_demo_code.sql', 'w').write(sql)
print('sql written', len(sql))
