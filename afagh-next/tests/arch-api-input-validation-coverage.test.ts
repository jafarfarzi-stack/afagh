/**
 * ════════════════════════════════════════════════════════════════════════
 *  گارد پوشش اعتبارسنجی ورودی Route Handlers (اقدام ۸ موج ۲ — راچت)
 *
 *  چرا وجود دارد:
 *    قرارداد api-validation.ts فقط وقتی ارزش دارد که «نُفوذ» داشته باشد:
 *      ۱) هر مسیرِ جهتیابنده (POST/PUT/PATCH) که `req.json()` می‌خواند باید از
 *         parseJsonBody/withValidatedJson بگذرد — مسیر JSON خراب هرگز ۵۰۰ نمی‌دهد.
 *      ۲) مسیرهای formData حساس باید از parseFormData با schema صریح بگذرند.
 *      ۳) فهرست «باقی‌مانده‌های شناخته‌شده» (admin/migration/*) بسته است؛
 *         افزودن مسیر formData تازهٔ بدون schema، تست را می‌شکند تا پوشش
 *         فقط رو به بالا برود و هرگز پس‌نشت نکند.
 *  بدون نیاز به DB/Redis.
 * ════════════════════════════════════════════════════════════════════════
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const NEXT = process.cwd();
const API = path.join(NEXT, 'src/app/api');

let pass = 0;
let fail = 0;
const ok = (cond: unknown, msg: string) => {
  if (cond) { pass++; console.log('  ✓ ' + msg); }
  else { fail++; console.error('  ✗ ' + msg); }
};

function walk(dir: string, acc: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, acc);
    else if (e.name === 'route.ts') acc.push(full);
  }
  return acc;
}

type Route = { rel: string; src: string };
const routes: Route[] = walk(API).map((f) => ({
  rel: path.relative(API, f).split(path.sep).join('/'),
  src: readFileSync(f, 'utf8'),
}));

const mutating = routes.filter((r) =>
  /export\s+(const|async function)\s+(POST|PUT|PATCH)\b/.test(r.src));
const jsonReaders = mutating.filter((r) => /req\.json\(\)/.test(r.src));
const formRoutes = mutating.filter((r) => /req\.formData\(\)/.test(r.src));

console.log(`\n══ مسیرهای جهتیابنده: ${mutating.length} · json: ${jsonReaders.length} · formData: ${formRoutes.length} ══`);

// ── ۱) هر خوانندهٔ JSON از قرارداد parseJsonBody می‌گذرد ──
ok(jsonReaders.every((r) => /parseJsonBody|withValidatedJson/.test(r.src)),
  `تمام ${jsonReaders.length} مسیرِ req.json() از parseJsonBody/withValidatedJson می‌گذرند`
  + (jsonReaders.length ? '' : ' (صفر = کسی دور قرارداد نزده)'));

// ── ۲) مسیرهای formData: schema صریح با parseFormData ──
//    (پس از مهاجرت دیگر req.formData() مستقیم ندارند؛ ملاک presence of parseFormData است)
const REQUIRED_FORM_VALIDATED = [
  'scope/term/route.ts',
  'scope/university/route.ts',
  'admin/doc-template/route.ts',
  'admin/archive/upload/route.ts',
  'student/document-requests/upload/route.ts',
  // فاز ۲ اقدام ۸ — پنج مسیر admin/migration/* (پیش‌تر در KNOWN_PENDING)
  'admin/migration/commit/route.ts',
  'admin/migration/dry-run/route.ts',
  'admin/migration/import/route.ts',
  'admin/migration/inspect/route.ts',
  'admin/migration/photos/route.ts',
];
for (const rel of REQUIRED_FORM_VALIDATED) {
  const r = mutating.find((x) => x.rel === rel);
  ok(r !== undefined && /parseFormData/.test(r.src),
    `formData حساس «${rel}» از parseFormData با schema صریح می‌گذرد`);
}

// ── ۳) راچت: هیچ مسیر جهتیابنده‌ای دیگر مستقیم req.formData() نمی‌خواند ──
//    فهرست KNOWN_PENDING (پنج مسیر admin/migration/*) در فاز ۲ اقدام ۸ خالی شد؛
//    هر مسیر تازه‌ای که مستقیم فرم بخواند این تست را می‌شکند و باید schema
//    صریح + parseFormData بگیرد.
const KNOWN_PENDING = new Set<string>([]);
const directFormReaders = mutating.filter((r) =>
  /req\.formData\(\)/.test(r.src) && !/parseFormData/.test(r.src) && !KNOWN_PENDING.has(r.rel));
ok(directFormReaders.length === 0,
  'هیچ مسیر جهتیابنده‌ای مستقیم req.formData() نمی‌خواند (همه از parseFormData می‌گذرند)'
  + (directFormReaders.length ? ' — خارج از فهرست: ' + directFormReaders.map((u) => u.rel).join(', ') : ''));

// ── ۴) کمکی همیشه موجود است (گارد حذف تصادفی) ──
const helper = readFileSync(path.join(NEXT, 'src/lib/api-validation.ts'), 'utf8');
ok(/export async function parseFormData/.test(helper), 'parseFormData در api-validation.ts موجود است');

console.log(`\nنتیجه: ${pass} موفق، ${fail} ناموفق`);
if (fail > 0) process.exit(1);
