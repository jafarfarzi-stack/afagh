#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════
 *  پشتیبان‌گیری پیش از استقرار (Pre-Deployment Backup — بازبینی مهندسی)
 *
 *  سناریوی پوشش: اگر drizzle-kit push یا پچ‌ها وسط استقرار شکست بخورند،
 *  نسخهٔ قبلی دیتابیس باید قابل بازگشت باشد. این اسکریپت در ابتدای migrator
 *  اجرا می‌شود (به‌قبل از هر تغییر اسکیما) و یک Dump فشردهٔ PostgreSQL
 *  (فرمت custom) در /backups می‌سازد.
 *
 *  بازیابی:
 *    اگر AFAGH_BACKUP_ENC_KEY تنظیم باشد، خروجی «afagh-<timestamp>.dump.enc» است
 *    (قالب AFAGH1 / AES-256-GCM) و متن ساده بی‌درنگ پاک می‌شود. بازگشایی:
 *      AFAGH_BACKUP_ENC_KEY=… node scripts/decrypt-backup.mjs /backups/afagh-….dump.enc out.dump
 *      pg_restore -d "$DATABASE_URL" out.dump -c --if-exists
 *    بدون کلید (فقط توسعه):
 *      pg_restore -d "$DATABASE_URL" /backups/afagh-<timestamp>.dump -c --if-exists
 *    (در کانتینر migrator: docker compose run --rm --entrypoint sh migrator)
 *
 *  اگر pg_dump روی سیستم نباشد:
 *    • توسعهٔ محلی → هشدار و ادامه (بدون توقف نصب).
 *    • ایمیج migrator (AFAGH_REQUIRE_BACKUP=1) → خطا و توقف (fail-closed).
 *      چرا؟ Dockerfile مرحلهٔ migrator هر دو تلاش نصب کلاینت را با `|| true`
 *      می‌پوشاند تا بیلد در شرایط شبکهٔ بد نشکند؛ پس ممکن است ایمیجی بدون
 *      هیچ postgresql-client ساخته شود. بدون این گیت، migrate-db.mjs خروجِ
 *      ۰ را «پشتیبان موفق» می‌خواند و مهاجرت‌ها روی پروداکشن بدون هیچ
 *      پشتیبانی اجرا می‌شدند (عبور ناامن و بی‌صدا).
 * ════════════════════════════════════════════════════════════════════════
 */
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, statSync, readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { backupKeyFromEnv, encryptFile, decryptFile, isEncryptedFile } from './lib/backup-crypto.mjs';

const PG_URL = process.env.DATABASE_URL;
/**
 * P0-2: مقصد پشتیبان باید *ماندگار* باشد.
 *   • در ایمیج migrator، /backups یک volume مشترک است (afagh_backups) —
 *     پیش از این همان‌جا نوشته می‌شد و با `docker compose down` می‌رفت.
 *   • اگر /backups قابل‌ساخت/نوشتنی نبود (توسعهٔ محلی) → ./backups کنار مخزن.
 *   • AFAGH_BACKUP_DIR برای هدایت به مسیر میزبان/NAS.
 */
const OUT_CANDIDATES = [process.env.AFAGH_BACKUP_DIR, '/backups', path.join(process.cwd(), 'backups')].filter(Boolean);
function pickOutDir() {
  for (const dir of OUT_CANDIDATES) {
    try {
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
      const probe = path.join(dir, '.afagh-write-probe');
      writeFileSync(probe, 'x');
      rmSync(probe, { force: true });
      return dir;
    } catch { /* بعدی را امتحان کن */ }
  }
  return null;
}

function pgDumpMajor() {
  try {
    // خروجی: «pg_dump (PostgreSQL) 16.4 (Debian ...)»
    const out = execFileSync('pg_dump', ['--version'], { encoding: 'utf8' });
    const m = out.match(/(\d+)\.\d+/) || out.match(/\)\s*(\d+)/);
    return m ? Number(m[1]) : null;
  } catch {
    return null;
  }
}

/** نسخهٔ اصلی سرور — بدون وابستگی به pg_dump */
async function serverMajor() {
  try {
    const { default: pg } = await import('pg');
    const c = new pg.Client({ connectionString: PG_URL });
    await c.connect();
    const r = await c.query('SHOW server_version');
    await c.end();
    const v = String(r.rows[0].server_version);
    return Number(v.split('.')[0]);
  } catch {
    return null;
  }
}

/** چند جدول public در دیتابیس هست؟ (برای داوری اندازهٔ dump) */
async function countPublicTables() {
  try {
    const { default: pg } = await import('pg');
    const c = new pg.Client({ connectionString: PG_URL });
    await c.connect();
    const r = await c.query(
      "select count(*)::int n from information_schema.tables where table_schema='public' and table_type='BASE TABLE'",
    );
    await c.end();
    return r.rows[0].n;
  } catch {
    return -1; // نامعلوم → سخت‌گیری حجم را بی‌مقدمه فعال نگه نداریم
  }
}

if (!PG_URL) {
  console.error('❌ DATABASE_URL لازم است.');
  process.exit(1);
}

// راه گریز آگاهانه — فقط وقتی خودتان تازه پشتیبان گرفته‌اید:
//     AFAGH_SKIP_BACKUP=1 docker compose up -d
if (process.env.AFAGH_SKIP_BACKUP === '1') {
  console.warn('⚠ AFAGH_SKIP_BACKUP=1 — پشتیبان‌گیری عمداً رد شد. مسئولیت با شماست.');
  process.exit(0);
}

const dumpV = pgDumpMajor();

// ── رمزگذاری پشتیبان (اقدام P1: دامپ بی‌رمز ممنوع در استقرار) ──
//   • AFAGH_BACKUP_ENC_KEY تنظیم باشد → پشتیبان به‌صورت .dump.enc نوشته می‌شود
//     و متن ساده بی‌درنگ پاک می‌شود (قالب AFAGH1، AES-256-GCM — scripts/lib/backup-crypto.mjs).
//   • تنظیم نباشد و AFAGH_REQUIRE_BACKUP=1 (ایمیج migrator) → توقف fail-closed؛
//     راه گریز آگاهانه: AFAGH_BACKUP_ALLOW_PLAINTEXT=1 (فقط برای گذار).
//   • توسعهٔ محلی → هشدار و دامپ ساده، مثل قبل.
const ENC_KEY = backupKeyFromEnv();
const REQUIRE_BACKUP = process.env.AFAGH_REQUIRE_BACKUP === '1';
const ALLOW_PLAINTEXT = process.env.AFAGH_BACKUP_ALLOW_PLAINTEXT === '1';
if (!ENC_KEY && REQUIRE_BACKUP && !ALLOW_PLAINTEXT) {
  console.error('❌ AFAGH_BACKUP_ENC_KEY تنظیم نشده — پشتیبان رمزگذاری‌نشده در محیط استقرار مجاز نیست.');
  console.error('   کلید بسازید و در .env بگذارید:  openssl rand -hex 32');
  console.error('   سپس:  AFAGH_BACKUP_ENC_KEY=<کلید> در .env  و  make up');
  console.error('   کلید را بیرون از سرور (گاوصندوق/مدیر رمز) نگه دارید؛ بدون آن پشتیبان باز نمی‌شود.');
  console.error('   فقط برای گذار موقت:  AFAGH_BACKUP_ALLOW_PLAINTEXT=1');
  process.exit(1);
}
if (!ENC_KEY && REQUIRE_BACKUP && ALLOW_PLAINTEXT) {
  console.warn('⚠ AFAGH_BACKUP_ALLOW_PLAINTEXT=1 — پشتیبان رمزگذاری‌نشده ساخته می‌شود (ریسک پذیرفته‌شده).');
}
if (dumpV === null) {
  // گیت fail-closed برای ایمیج migrator: نبودِ ابزار ≠ پشتیبان موفق.
  if (process.env.AFAGH_REQUIRE_BACKUP === '1') {
    console.error('❌ pg_dump در ایمیج migrator یافت نشد — بدون ابزار پشتیبان، استقرار متوقف شد.');
    console.error('   ایمیج migrator را دوباره بسازید (docker compose build --no-cache migrator).');
    console.error('   فقط اگر همین حالا دستی پشتیبان گرفته‌اید: AFAGH_SKIP_BACKUP=1');
    process.exit(1);
  }
  console.warn('⚠ pg_dump یافت نشد — پشتیبان‌گیری رد شد (در ایمیج migrator موجود است؛ فقط توسعه).');
  process.exit(0);
}

// ⚠️ pg_dump قدیمی‌تر از سرور، حاضر به کار نیست («server version mismatch»).
//    این یک نقص ابزار است نه خطر داده؛ ولی چون پشتیبان‌گیری نخستین گام
//    migrator است، بی‌آنکه معلوم شود کل استقرار را متوقف می‌کرد. حالا پیام
//    دقیق می‌دهیم تا کاربر بداند چه چیزی را باید درست کند.
const srvV = await serverMajor();
if (srvV !== null && dumpV < srvV) {
  console.error(
    `❌ ناسازگاری نسخه: pg_dump نسخهٔ ${dumpV} است ولی سرور PostgreSQL نسخهٔ ${srvV}.\n` +
    `   pg_dump قدیمی‌تر از سرور کار نمی‌کند.\n` +
    `   راه‌حل: ایمیج migrator را دوباره بسازید تا postgresql-client-${srvV} نصب شود:\n` +
    `       docker compose build --no-cache migrator && docker compose up -d\n` +
    `   اگر سرورتان به apt.postgresql.org دسترسی ندارد و پشتیبان دستی گرفته‌اید:\n` +
    `       AFAGH_SKIP_BACKUP=1 docker compose up -d`);
  process.exit(1);
}

const OUT_DIR = pickOutDir();
if (!OUT_DIR) {
  console.error('❌ هیچ پوشهٔ نوشتنی برای پشتیبان پیدا نشد (AFAGH_BACKUP_DIR / /backups / ./backups).');
  console.error('   در compose این پوشه volume است:  afagh_backups:/backups — اگر ایمیج قدیمی است، دوباره بسازید.');
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const plainFile = path.join(OUT_DIR, `afagh-${stamp}.dump`);
try {
  execFileSync('pg_dump', [PG_URL, '-Fc', '-f', plainFile], { stdio: 'inherit' });
} catch (err) {
  console.error('❌ پشتیبان‌گیری ناموفق — استقرار متوقف شد (حفظ داده مقدم بر تغییر است):', err.message);
  process.exit(1);
}

// ── P0-2: یک Dump که خوانده نشود، پشتیبان نیست ──
// ۱) فهرست‌پذیری با pg_restore (ساختار واقعاً قابل بازگردانی است؟)
// ۲) حداقل اندازه (dump خالی ≈ چند بایت؛ دیتابیس این پروژه صدها کیلوبایت+)
// ۳) فایل کنارآمد sha256 تا «verify-backup» و بازبینی دیسک/NAS ممکن باشد
// حجم آرشیو تنها وقتی نشانهٔ خرابی است که دیتابیس واقعاً جدول داشته باشد:
// در نخستین استقرار (و در CI) دیتابیس خالی است و dump سالمِ آن عمداً کوچک است.
const publicTables = await countPublicTables();
try {
  const listing = execFileSync('pg_restore', ['--list', plainFile], { encoding: 'buffer', maxBuffer: 64 << 20 });
  const bytes = statSync(plainFile).size;
  if (publicTables > 0 && bytes < 4096) throw new Error(`حجم غیرمنتظرهٔ کم برای ${publicTables} جدول: ${bytes} بایت`);
  if (publicTables > 0 && listing.length < 64) throw new Error('pg_restore --list خروجی ندارد (آرشیو خراب است)');
} catch (err) {
  console.error('❌ پشتیبان ساخته شد ولی راستی‌آزمایی نشد — همان بی‌اتکا بودن است؛ استقرار متوقف شد:', err.message);
  try { rmSync(plainFile, { force: true }); } catch {}
  process.exit(1);
}

// ── رمزگذاری (اگر کلید تنظیم باشد): رمز کن، بازخوانی را اثبات کن، متن ساده را پاک کن ──
let finalFile = plainFile;
let encrypted = false;
if (ENC_KEY) {
  const encFile = plainFile + '.enc';
  const probe = path.join(os.tmpdir(), `afagh-enc-probe-${randomBytes(4).toString('hex')}.dump`);
  try {
    await encryptFile(plainFile, encFile, ENC_KEY);
    // اثبات دوربرگردان: بدون بازگشایی موفق، پشتیبان رمزشده «قابل اتکا» نیست
    await decryptFile(encFile, probe, ENC_KEY);
    const listing = execFileSync('pg_restore', ['--list', probe], { encoding: 'buffer', maxBuffer: 64 << 20 });
    if (publicTables > 0 && listing.length < 64) throw new Error('فایل رمزگشایی‌شده فهرست‌پذیر نیست');
    try { rmSync(plainFile, { force: true }); } catch {} // متن ساده نباید روی دیسک بماند
    finalFile = encFile;
    encrypted = true;
  } catch (err) {
    console.error('❌ رمزگذاری/راستی‌آزمایی پشتیبان ناموفق — استقرار متوقف شد:', err.message);
    try { rmSync(probe, { force: true }); } catch {}
    try { rmSync(encFile, { force: true }); } catch {}
    try { rmSync(plainFile, { force: true }); } catch {}
    process.exit(1);
  } finally {
    try { rmSync(probe, { force: true }); } catch {}
  }
}

const bytes = statSync(finalFile).size;
const sha = createHash('sha256').update(readFileSync(finalFile)).digest('hex');
writeFileSync(finalFile + '.sha256', `${sha}  ${path.basename(finalFile)}\n`, { mode: 0o600 });
writeFileSync(path.join(OUT_DIR, 'LATEST'), path.basename(finalFile) + '\n');
console.log(
  `✅ پشتیبان پیش از استقرار: ${finalFile} (${(bytes / 1048576).toFixed(2)}MB، sha256 ${sha.slice(0, 12)}…` +
  `${encrypted ? '، رمزگذاری‌شده AFAGH1' : '، ⚠ بدون رمزگذاری'})` +
  (publicTables === 0 ? ' · دیتابیس خالی بود — اندازهٔ کوچک طبیعی است' : ''),
);

// ── retention: فقط AFAGH_BACKUP_KEEP نسخهٔ آخر می‌ماند (پیش‌فرض ۱۴) تا دیسک پر نشود ──
const keep = Number(process.env.AFAGH_BACKUP_KEEP ?? 14);
if (Number.isFinite(keep) && keep > 0) {
  const dumps = readdirSync(OUT_DIR).filter((f) => /^afagh-.*\.dump(\.enc)?$/.test(f)).sort().reverse();
  for (const old of dumps.slice(keep)) {
    try { rmSync(path.join(OUT_DIR, old), { force: true }); rmSync(path.join(OUT_DIR, old + '.sha256'), { force: true }); } catch {}
  }
  if (dumps.length > keep) console.log(`   (retention) ${dumps.length - keep} پشتیبان کهنه حذف شد — ${keep} آخر نگه داشته شد`);
}
