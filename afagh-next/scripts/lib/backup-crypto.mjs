#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════
 *  backup-crypto.mjs — رمزنگاری پشتیبان با AES-256-GCM (بدون وابستگی بیرونی)
 *
 *  چرا این‌جا و نه age/gpg؟
 *    ایمیج migrator نه age دارد نه gpg را تضمین‌شده؛ ولی Node همیشه هست.
 *    پس زنجیرهٔ فعال (make backup → backup-db.mjs) خودش رمز می‌کند و
 *    بازیابی/راستی‌آزمایی هم با همین ماژول رمزگشایی می‌کند. scripts/phase5
 *    (age/gpg) فقط برای پشتیبان‌های قدیمی باقی مانده است.
 *
 *  قالب فایل (نسخهٔ ۱):
 *      "AFAGH1" (۶ بایت) | salt (۱۶) | iv (۱۲) | ciphertext (n) | tag (۱۶)
 *
 *  کلید: HKDF-SHA256(passphrase = AFAGH_BACKUP_ENC_KEY, salt, info) → ۳۲ بایت
 *    • salt در هر فایل تازه است، پس دو پشتیبان با کلید یکسان، کلید و IV
 *      متفاوت دارند (بدون بازاستفادهٔ (کلید, IV) که GCM را می‌شکند).
 *    • passphrase می‌تواند هر رشته‌ای باشد؛ HKDF آن را به کلید ۳۲بایتی
 *      با توزیع یکنواخت تبدیل می‌کند.
 * ════════════════════════════════════════════════════════════════════════
 */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import {
  appendFileSync, closeSync, createReadStream, createWriteStream, openSync, readSync, statSync, writeFileSync,
} from 'node:fs';
import { pipeline } from 'node:stream/promises';

export const MAGIC = Buffer.from('AFAGH1', 'ascii');
export const HEADER_LEN = MAGIC.length + 16 + 12; // ۳۴
export const TAG_LEN = 16;
const SALT_LEN = 16;
const IV_LEN = 12;
const INFO = 'afagh-backup-v1';
const KEY_LEN = 32;

/** کلید رمز از محیط؛ رشتهٔ خالی/فاصله = تنظیم‌نشده. */
export function backupKeyFromEnv(env = process.env) {
  const raw = env.AFAGH_BACKUP_ENC_KEY;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function deriveKey(passphrase, salt) {
  return Buffer.from(hkdfSync('sha256', Buffer.from(passphrase, 'utf8'), salt, Buffer.from(INFO, 'utf8'), KEY_LEN));
}

/** آیا این فایل با قالب AFAGH1 رمز شده است؟ (بر پایهٔ امضای ابتدای فایل، نه پسوند) */
export function isEncryptedFile(file) {
  let fd;
  try {
    fd = openSync(file, 'r');
    const head = Buffer.alloc(MAGIC.length);
    const n = readSync(fd, head, 0, MAGIC.length, 0);
    return n === MAGIC.length && head.equals(MAGIC);
  } catch {
    return false;
  } finally {
    if (fd !== undefined) {
      try { closeSync(fd); } catch { /* بی‌اهمیت */ }
    }
  }
}

/**
 * رمزگذاری فایل ورودی به خروجی. خروجی با mode 0600 ساخته می‌شود.
 * ترتیب نوشتن: سربرگ → بدنهٔ رمزشده (stream) → برچسب احراز اصالت.
 */
export async function encryptFile(inFile, outFile, passphrase) {
  if (!passphrase) throw new Error('passphrase لازم است');
  const salt = randomBytes(SALT_LEN);
  const iv = randomBytes(IV_LEN);
  const key = deriveKey(passphrase, salt);
  const cipher = createCipheriv('aes-256-gcm', key, iv, { authTagLength: TAG_LEN });

  // سربرگ جدا نوشته می‌شود تا stream رمزگذاری بتواند در ادامه append شود.
  writeFileSync(outFile, Buffer.concat([MAGIC, salt, iv]), { mode: 0o600 });
  await pipeline(createReadStream(inFile), cipher, createWriteStream(outFile, { flags: 'a', mode: 0o600 }));
  appendFileSync(outFile, cipher.getAuthTag());
  return { bytes: statSync(outFile).size };
}

/**
 * رمزگشایی فایل AFAGH1. `outFile` می‌تواند مسیر فایل باشد یا یک writable stream
 * (مثلاً process.stdout برای پایپ). خطای احراز اصالت = پرتاب.
 */
export async function decryptFile(inFile, outFile, passphrase) {
  if (!passphrase) throw new Error('passphrase لازم است');
  const toStream = typeof outFile === 'object' && outFile !== null && typeof outFile.write === 'function';
  const size = statSync(inFile).size;
  const header = Buffer.alloc(HEADER_LEN);
  const fd = openSync(inFile, 'r');
  try {
    readSync(fd, header, 0, HEADER_LEN, 0);
  } finally {
    closeSync(fd);
  }
  if (!header.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error('این فایل با قالب AFAGH1 رمز نشده است');
  }
  const salt = header.subarray(MAGIC.length, MAGIC.length + SALT_LEN);
  const iv = header.subarray(MAGIC.length + SALT_LEN, HEADER_LEN);
  const cipherLen = size - HEADER_LEN - TAG_LEN;
  if (cipherLen <= 0) throw new Error('فایل رمزشده ناقص است (بدنهٔ خالی)');

  const tag = Buffer.alloc(TAG_LEN);
  const fd2 = openSync(inFile, 'r');
  try {
    readSync(fd2, tag, 0, TAG_LEN, HEADER_LEN + cipherLen);
  } finally {
    closeSync(fd2);
  }

  const key = deriveKey(passphrase, salt);
  const decipher = createDecipheriv('aes-256-gcm', key, iv, { authTagLength: TAG_LEN });
  decipher.setAuthTag(tag);
  await pipeline(
    createReadStream(inFile, { start: HEADER_LEN, end: HEADER_LEN + cipherLen - 1 }),
    decipher,
    toStream ? outFile : createWriteStream(outFile, { mode: 0o600 }),
    { end: !toStream },
  );
  return { bytes: toStream ? cipherLen : statSync(outFile).size };
}
