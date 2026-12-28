p = 'src/index.js'
s = open(p).read()

pairs = [
    ("get('/admin/content', async (ctx) => {", "get(/^\\/admin\\/content\\/?$/, async (ctx) => {"),
    ("post('/admin/content', async (ctx) => {", "post(/^\\/admin\\/content\\/?$/, async (ctx) => {"),
    ("get('/admin/plans', async (ctx) => {", "get(/^\\/admin\\/plans\\/?$/, async (ctx) => {"),
    ("post('/admin/content/footer', async (ctx) => {", "post(/^\\/admin\\/content\\/footer\\/?$/, async (ctx) => {"),
]
for old, new in pairs:
    assert old in s, old
    s = s.replace(old, new, 1)

open(p, 'w').write(s)
print('routes registered as RegExp like the rest of the tree')
