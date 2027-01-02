/**
 * نگهبان بارگذاری PDF در مرورگر (pdfjs-dist):
 *     npx tsx tests/pdf-worker-vendor.test.ts
 *
 * حادثهٔ واقعی (۱۴۰۴): روی سایت زنده، واردسازی PDF با خطای
 *   No "GlobalWorkerOptions.workerSrc" specified.
 * شکست می‌خورد. در pdfjs 4.x گزینهٔ disableWorker حذف شده و بدون workerSrc
 * هیچ سندی باز نمی‌شود. راه‌حل پایدار، میزبانی same-originِ worker نسخه‌پین‌شده
 * در public/vendor/pdfjs/<version>/ است (سازگار با CSP «فقط 'self'» و خروجی
 * standalone داکر که فقط public/ و .next/static را کپی می‌کند).
 *
 * این تست بررسی می‌کند فایل worker برای نسخهٔ دقیق قفل‌شده موجود باشد و کد
 * استخراج واقعاً همان مسیر را به GlobalWorkerOptions بدهد.
 */
import { readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let pass = 0;
let fail = 0;
const ok = (cond: boolean, name: string, extra = ''): void => {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.error(`  ✗ ${name}${extra ? `\n      ${extra}` : ''}`); }
};

const read = (p: string): string => readFileSync(p, 'utf8');

// ── نسخهٔ دقیق نصب‌شده از package-lock (نه بازهٔ ^4.x package.json) ──
const lockPath = path.join(ROOT, 'package-lock.json');
const lock = JSON.parse(read(lockPath)) as {
  packages?: Record<string, { version?: string }>;
};
const lockedVersion = lock.packages?.['node_modules/pdfjs-dist']?.version ?? '';
ok(/^\d+\.\d+\.\d+$/.test(lockedVersion), 'نسخهٔ pdfjs-dist در package-lock قفل شده است', lockedVersion);

// ── فایل worker هم‌مبدأ برای همان نسخه در public/vendor ──
const workerRel = path.join('public', 'vendor', 'pdfjs', lockedVersion, 'pdf.worker.min.mjs');
const workerAbs = path.join(ROOT, workerRel);
ok(existsSync(workerAbs), `فایل worker هم‌مبدأ موجود است: ${workerRel}`);
if (existsSync(workerAbs)) {
  const size = statSync(workerAbs).size;
  ok(size > 500_000, `worker واقعی است (${(size / 1024).toFixed(0)} KB)، نه صفحهٔ خطای HTML`, `size=${size}`);
  const head = readFileSync(workerAbs, 'utf8').slice(0, 200).trimStart();
  ok(!head.startsWith('<'), 'محتوای worker جاوااسکریپت است، نه HTML');
}

// ── کد استخراج: workerSrc درست و همان مسیر نسخه‌دار ──
const pdfLib = read(path.join(ROOT, 'src', 'lib', 'exam-pdf-text.ts'));
ok(/GlobalWorkerOptions\.workerSrc/.test(pdfLib), 'exam-pdf-text workerSrc را برای pdfjs تنظیم می‌کند');
ok(
  new RegExp(`/vendor/pdfjs/\\$\\{[^}]*version[^}]*\\}/pdf\\.worker\\.min\\.mjs`).test(pdfLib)
    || pdfLib.includes(`/vendor/pdfjs/${lockedVersion}/pdf.worker.min.mjs`),
  'مسیر worker نسخه‌پین‌شدهٔ /vendor/pdfjs/<version>/ استفاده می‌شود',
);
ok(/pdfjs\.version|PDFJS_FALLBACK_VERSION/.test(pdfLib), 'نسخهٔ مسیر از ماژول pdfjs (یا fallback ثابت) می‌آید');
ok(!/disableWorker\s*:\s*true/.test(pdfLib), 'گزینهٔ منسوخ/بی‌اثر disableWorker حذف شده است (در pdfjs 4.x وجود ندارد)');

// ── CSP: worker همان‌مبدأ باید مجاز باشد (default-src 'self' کافی است؛
//    اگر روزی worker-src صریح اضافه شد نباید 'none'/cross-origin باشد) ──
const caddyPath = path.join(ROOT, '..', 'caddy', 'Caddyfile');
if (existsSync(caddyPath)) {
  const caddy = read(caddyPath);
  const cspLine = caddy.split('\n').find(l => l.includes('Content-Security-Policy') && l.includes('default-src')) ?? '';
  const workerSrc = /worker-src\s+([^;"]+)/.exec(cspLine)?.[1] ?? '';
  ok(!/worker-src[^;]*'none'/.test(cspLine), 'CSP جلوی worker همان‌مبدأ را با worker-src \'none\' نبسته است');
  if (workerSrc) {
    ok(/'self'/.test(workerSrc), `worker-src صریح CSP شامل 'self' است: ${workerSrc.trim()}`);
  } else {
    ok(/default-src[^;]*'self'/.test(cspLine), 'CSP default-src \'self\' دارد پس worker همان‌مبدأ مجاز است');
  }
}

console.log(`\nنتیجه: ${pass} قبول / ${fail} رد`);
if (fail > 0) process.exit(1);
