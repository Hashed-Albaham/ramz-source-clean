p = 'src/index.js'
s = open(p).read()
old = """    const ar = String(fields[`ar__${entry.key}`] ?? '').trim();
    const en = String(fields[`en__${entry.key}`] ?? '').trim();"""
new = """    // مفتاح لم يصل في النموذج لا يُمسّ: الحفظ الجزئي لا يمحو بقية النصوص.
    if (!(`${'ar__'}${entry.key}` in fields) && !(`${'en__'}${entry.key}` in fields)) continue;
    const ar = String(fields[`ar__${entry.key}`] ?? '').trim();
    const en = String(fields[`en__${entry.key}`] ?? '').trim();"""
assert old in s
s = s.replace(old, new, 1)
open(p, 'w').write(s)
print('partial save guard added')
