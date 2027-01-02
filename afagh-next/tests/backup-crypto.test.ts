/**
 * ════════════════════════════════════════════════════════════════════════
 *  تست ماژول رمزنگاری پشتیبان — scripts/lib/backup-crypto.mjs
 *
 *  چرا وجود دارد:
 *    زنجیرهٔ پشتیبان از «دامپ خام» به «AFAGH1 (AES-256-GCM)» تغییر کرده و
 *    بازیابی/راستی‌آزمایی به همین ماژول وابسته است. این تست تضمین می‌کند:
 *      • رفت‌وبرگشت بیت‌به‌بیت سالم است (دادهٔ دودویی و حجم بزرگ‌تر از بافر)،
 *      • کلید اشتباه یا دستکاری بدنه/برچسب ⇒ خطای احراز اصالت،
 *      • دو رمزگذاری از یک ورودی، salt و IV متفاوت دارند (بدون بازاستفاده)،
 *      • تشخیص رمزشدگی بر پایهٔ امضای فایل است نه پسوند،
 *      • خروجی به stream (پایپ به stdout) هم کار می‌کند،
 *      • AFAGH_BACKUP_ENC_KEY خالی/فاصله = تنظیم‌نشده.
 * ════════════════════════════════════════════════════════════════════════
 */
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Writable } from 'node:stream';
import {
  MAGIC, HEADER_LEN, TAG_LEN,
  backupKeyFromEnv, encryptFile, decryptFile, isEncryptedFile,
} from '../scripts/lib/backup-crypto.mjs';

let pass = 0;
let fail = 0;
const ok = (c: boolean, m: string): void => {
  if (c) { pass++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); }
};

async function rejects(fn: () => Promise<unknown>): Promise<boolean> {
  try { await fn(); return false; } catch { return true; }
}

async function main(): Promise<void> {
  const dir = mkdtempSync(path.join(tmpdir(), 'afagh-crypto-test-'));
  try {
    // ── ۱) رفت‌وبرگشت دادهٔ متنی ─────────────────────────────────────
    const srcText = path.join(dir, 'small.dump');
    const plain = 'PGDMP sample backup body\n'.repeat(64);
    writeFileSync(srcText, plain, 'utf8');
    const enc1 = path.join(dir, 'small.dump.enc');
    const out1 = path.join(dir, 'small.out.dump');
    await encryptFile(srcText, enc1, 'pass-one');
    ok(isEncryptedFile(enc1), 'فایل خروجی با امضای AFAGH1 شناسایی می‌شود');
    ok(!isEncryptedFile(srcText), 'فایل ساده به‌عنوان رمزشده شناسایی نمی‌شود');
    ok(readFileSync(enc1).subarray(0, MAGIC.length).equals(MAGIC), 'سربرگ با «AFAGH1» شروع می‌شود');
    await decryptFile(enc1, out1, 'pass-one');
    ok(readFileSync(out1, 'utf8') === plain, 'رمزگشایی، متن اصلی را بیت‌به‌بیت برمی‌گرداند');

    // ── ۲) دادهٔ دودویی و بزرگ‌تر از بافر جریان ───────────────────────
    const srcBin = path.join(dir, 'bin.dump');
    const bin = randomBytes(300 * 1024 + 37); // ۳۰۰KiB+ ⇒ چند chunk
    writeFileSync(srcBin, bin);
    const encBin = path.join(dir, 'bin.dump.enc');
    const outBin = path.join(dir, 'bin.out.dump');
    await encryptFile(srcBin, encBin, 'pass-binary');
    await decryptFile(encBin, outBin, 'pass-binary');
    ok(Buffer.compare(readFileSync(outBin), bin) === 0, 'دادهٔ دودویی ۳۰۰KiB بدون تغییر برمی‌گردد');

    // اندازهٔ فایل: سربرگ + دست‌کم یک بایت بدنه + برچسب
    const encSize = readFileSync(encBin).length;
    ok(encSize === HEADER_LEN + bin.length + TAG_LEN, 'طول فایل رمزشده = سربرگ + بدنه + برچسب');

    // ── ۳) salt/IV تازه در هر فایل ───────────────────────────────────
    const encA = path.join(dir, 'a.enc');
    const encB = path.join(dir, 'b.enc');
    await encryptFile(srcText, encA, 'same-key');
    await encryptFile(srcText, encB, 'same-key');
    const bufA = readFileSync(encA);
    const bufB = readFileSync(encB);
    const saltA = bufA.subarray(MAGIC.length, MAGIC.length + 16);
    const saltB = bufB.subarray(MAGIC.length, MAGIC.length + 16);
    const ivA = bufA.subarray(MAGIC.length + 16, HEADER_LEN);
    const ivB = bufB.subarray(MAGIC.length + 16, HEADER_LEN);
    ok(!saltA.equals(saltB), 'دو رمزگذاری، salt متفاوت دارند');
    ok(!ivA.equals(ivB), 'دو رمزگذاری، IV متفاوت دارند');
    ok(!bufA.equals(bufB), 'دو رمزگذاری از یک ورودی، خروجی یکسان ندارند');

    // ── ۴) کلید اشتباه ⇒ خطای احراز اصالت ────────────────────────────
    const wrongOut = path.join(dir, 'wrong.dump');
    ok(await rejects(() => decryptFile(enc1, wrongOut, 'pass-two')), 'کلید اشتباه رد می‌شود');

    // ── ۵) دستکاری بدنه ⇒ خطای احراز اصالت ──────────────────────────
    const tampered = path.join(dir, 'tampered.enc');
    const tb = Buffer.from(readFileSync(enc1));
    tb[HEADER_LEN] ^= 0xff; // یک بایت از بدنه
    writeFileSync(tampered, tb);
    ok(await rejects(() => decryptFile(tampered, path.join(dir, 't.out'), 'pass-one')), 'دستکاری بدنه تشخیص داده می‌شود');

    // ── ۶) دستکاری برچسب ⇒ خطای احراز اصالت ─────────────────────────
    const tamperedTag = path.join(dir, 'tampered-tag.enc');
    const tt = Buffer.from(readFileSync(enc1));
    tt[tt.length - 1] ^= 0xff;
    writeFileSync(tamperedTag, tt);
    ok(await rejects(() => decryptFile(tamperedTag, path.join(dir, 't2.out'), 'pass-one')), 'دستکاری برچسب تشخیص داده می‌شود');

    // ── ۷) فایل بدون قالب AFAGH1 ─────────────────────────────────────
    ok(await rejects(() => decryptFile(srcText, path.join(dir, 'plain.out'), 'pass-one')), 'فایل غیر AFAGH1 رد می‌شود');

    // ── ۸) فایل ناقص (بدنهٔ خالی) ────────────────────────────────────
    const truncated = path.join(dir, 'truncated.enc');
    writeFileSync(truncated, Buffer.concat([MAGIC, randomBytes(16 + 12)])); // فقط سربرگ
    ok(await rejects(() => decryptFile(truncated, path.join(dir, 'tr.out'), 'pass-one')), 'فایل بدون بدنه رد می‌شود');

    // ── ۹) خروجی به stream (پایپ) ────────────────────────────────────
    // decryptFile با { end: false } می‌نویسد تا process.stdout بسته نشود؛
    // پس این‌جا هم یک Writable ساده می‌دهیم و پایان کار را از خود decryptFile می‌گیریم.
    const chunks: Buffer[] = [];
    const sink = new Writable({
      write(chunk, _enc, cb) { chunks.push(Buffer.from(chunk)); cb(); },
    });
    await decryptFile(enc1, sink as unknown as NodeJS.WritableStream, 'pass-one');
    ok(Buffer.concat(chunks).toString('utf8') === plain, 'رمزگشایی به stream خروجی درست می‌دهد');

    // ── ۱۰) کلید از محیط ─────────────────────────────────────────────
    ok(backupKeyFromEnv({ AFAGH_BACKUP_ENC_KEY: '  abc  ' } as unknown as NodeJS.ProcessEnv) === 'abc', 'کلید محیط trim می‌شود');
    ok(backupKeyFromEnv({ AFAGH_BACKUP_ENC_KEY: '   ' } as unknown as NodeJS.ProcessEnv) === null, 'کلید فقط‌فاصله = تنظیم‌نشده');
    ok(backupKeyFromEnv({} as unknown as NodeJS.ProcessEnv) === null, 'نبودِ کلید = null');

    // ── ۱۱) passphrase خالی ⇒ خطا ───────────────────────────────────
    ok(await rejects(() => encryptFile(srcText, path.join(dir, 'e.enc'), '')), 'رمزگذاری با passphrase خالی رد می‌شود');
    ok(await rejects(() => decryptFile(enc1, path.join(dir, 'd.out'), '')), 'رمزگشایی با passphrase خالی رد می‌شود');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  console.log(`\nنتیجه: ${pass} موفق، ${fail} ناموفق`);
  if (fail > 0) process.exit(1);
}

main().catch((err) => {
  console.error('✗ خطای غیرمنتظرهٔ تست:', err);
  process.exit(1);
});
