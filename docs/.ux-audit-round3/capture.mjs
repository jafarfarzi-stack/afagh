#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════
 *  ضبط‌کنندهٔ شواهد مرورگری UX (بازسازی — F-P2-5 / اقدام ۱۰ موج ۱)
 *
 *  چرا وجود دارد:
 *    گارد `tests/arch-proctor-alumni-coverage.test.ts` هر رکورد شواهد را
 *    ملزم می‌کند buildId/کامیت را ثبت کند تا شواهد UX قابل انتساب به بیلد
 *    مشخص باشند. فایل اصلی در دور سوم ممیزی UX محلی ساخته شده بود اما هرگز
 *    commit نشد و گم شد؛ این نسخه همان قرارداد را با اجرای واقعی بازسازی
 *    می‌کند: هر رکورد = اسکرین‌شات + وضعیت HTTP + خطاهای کنسول + BUILD_CONTEXT.
 *
 *  کاربرد:
 *    node docs/.ux-audit-round3/capture.mjs \
 *      http://127.0.0.1:8080/proctor http://127.0.0.1:8080/alumni
 *    خروجی: docs/.ux-audit-round3/evidence/<UTC>/  (records.json + *.png)
 *
 *  پیش‌نیاز (فقط برای همین ابزار ممیزی، نه CI):
 *      npm i -D playwright && npx playwright install chromium
 *    در نبودِ playwright، با پیام صریح fail-closed می‌شود (شواهد بی‌صدا
 *    ناقص نمی‌مانند).
 * ════════════════════════════════════════════════════════════════════════
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NEXT = path.resolve(HERE, '..', '..', 'afagh-next');
const EVIDENCE_ROOT = path.join(HERE, 'evidence');

/** زمینهٔ بیلد — در «همهٔ» رکوردها با ...BUILD_CONTEXT پخش می‌شود تا هر
 *  شاهدِ ضبط‌شده قابل انتساب به بیلد/کامیت دقیق باشد (گارد F-P2-5). */
function getBuildContext() {
  const buildIdPath = path.join(NEXT, '.next', 'BUILD_ID');
  let buildId = null;
  if (existsSync(buildIdPath)) {
    buildId = readFileSync(buildIdPath, 'utf8').trim() || null;
  }
  let commit = null;
  try {
    commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      cwd: path.resolve(NEXT, '..'),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim() || null;
  } catch { /* مخزن گیت در دسترس نیست */ }
  return {
    buildId,
    commit,
    node: process.version,
    capturedAt: new Date().toISOString(),
    appVersion: (() => {
      try {
        const pkg = JSON.parse(readFileSync(path.join(NEXT, 'package.json'), 'utf8'));
        return pkg.version || null;
      } catch { return null; }
    })(),
  };
}

const BUILD_CONTEXT = getBuildContext();

async function captureAll(urls) {
  let chromium;
  try {
    ({ chromium } = await import('playwright'));
  } catch {
    console.error('❌ playwright در دسترس نیست. برای ابزار ممیزی UX نصب کنید:');
    console.error('   npm i -D playwright && npx playwright install chromium');
    process.exit(2);
  }

  if (urls.length === 0) {
    console.error('استفاده: node docs/.ux-audit-round3/capture.mjs <url> [url…]');
    process.exit(2);
  }

  const dir = path.join(EVIDENCE_ROOT, new Date().toISOString().replace(/[:.]/g, '-'));
  mkdirSync(dir, { recursive: true });
  const records = [];

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const consoleErrors = [];
  page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
  page.on('pageerror', (err) => consoleErrors.push(String(err)));

  for (const url of urls) {
    const slug = url.replace(/^https?:\/\//, '').replace(/[^a-z0-9]+/gi, '-').slice(0, 60) || 'page';
    let status = null;
    try {
      const resp = await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
      status = resp ? resp.status() : null;
    } catch (err) {
      consoleErrors.push(`goto failed: ${err.message}`);
    }
    const shot = path.join(dir, `${slug}.png`);
    try { await page.screenshot({ path: shot, fullPage: true }); } catch { /* ادامه */ }
    records.push({
      name: slug,
      url,
      status,
      screenshot: path.basename(shot),
      consoleErrors,
      ...BUILD_CONTEXT,
    });
    console.log(`  ✓ ${url} → ${slug}.png (HTTP ${status ?? '—'})`);
  }

  await browser.close();
  writeFileSync(path.join(dir, 'records.json'), JSON.stringify(records, null, 2), 'utf8');
  console.log(`✅ ${records.length} رکورد + زمینهٔ بیلد (buildId=${BUILD_CONTEXT.buildId ?? '—'}، commit=${BUILD_CONTEXT.commit ?? '—'}) در ${dir}`);
}

captureAll(process.argv.slice(2)).catch((err) => {
  console.error('❌ ضبط شواهد ناموفق بود:', err);
  process.exit(1);
});
