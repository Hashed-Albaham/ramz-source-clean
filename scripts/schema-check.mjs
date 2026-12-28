// يمنع تكرار عطل «عمود ناقص في القاعدة المنشورة»: يقارن أعمدة كل جدول في
// schema.js بما هو فعلاً في قاعدة D1 البعيدة، ويفشل إن نقص عمود.
//
// node scripts/schema-check.mjs --db ramz-db-preview
// node scripts/schema-check.mjs --db ramz-db          (الإنتاج، قراءة فقط)

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const at = (flag, fallback) => { const i = args.indexOf(flag); return i === -1 ? fallback : args[i + 1]; };
const dbName = at('--db', 'ramz-db-preview');

const source = readFileSync(new URL('../src/lib/schema.js', import.meta.url), 'utf8');
const tables = {};
for (const match of source.matchAll(/CREATE TABLE IF NOT EXISTS\s+(\w+)\s*\(([\s\S]*?)\)`/g)) {
  const [, name, body] = match;
  const columns = [];
  for (const line of body.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('--')) continue;
    const column = /^([a-z_][a-z0-9_]*)\s+(TEXT|INTEGER|REAL|BLOB|NUMERIC)/i.exec(trimmed);
    if (column) columns.push(column[1]);
  }
  if (columns.length) tables[name] = columns;
}

const remoteColumns = (table) => {
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', dbName, '--remote', '--json', '--command', `PRAGMA table_info(${table})`], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 4 * 1024 * 1024,
  });
  const parsed = JSON.parse(out.slice(out.indexOf('[')))[0].results || [];
  return parsed.map((row) => row.name);
};

let missing = 0;
let checked = 0;
for (const [table, columns] of Object.entries(tables)) {
  let actual;
  try {
    actual = remoteColumns(table);
  } catch (error) {
    console.log(`✗ تعذّرت قراءة ${table}: ${String(error?.message || error).split('\n')[0]}`);
    missing += 1;
    continue;
  }
  if (!actual.length) {
    console.log(`✗ الجدول ${table} غير موجود في ${dbName}`);
    missing += 1;
    continue;
  }
  const absent = columns.filter((column) => !actual.includes(column));
  checked += 1;
  if (absent.length) {
    console.log(`✗ ${table}: أعمدة ناقصة في ${dbName}: ${absent.join(', ')}`);
    missing += absent.length;
  }
}

console.log(`فُحص ${checked} جدولاً في ${dbName}: ${missing ? `${missing} مشكلة` : 'لا عمود ناقص'}`);
if (missing) process.exitCode = 1;
