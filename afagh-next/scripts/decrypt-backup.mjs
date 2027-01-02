#!/usr/bin/env node
/**
 * ════════════════════════════════════════════════════════════════════════
 *  decrypt-backup.mjs — بازگشایی پشتیبان AFAGH1 (AES-256-GCM)
 *
 *  کاربرد:
 *    AFAGH_BACKUP_ENC_KEY=… node scripts/decrypt-backup.mjs <in.dump.enc> <out.dump>
 *    AFAGH_BACKUP_ENC_KEY=… node scripts/decrypt-backup.mjs <in.dump.enc> -     # به stdout
 *
 *  scripts/phase5/restore-drill.sh برای پشتیبان‌های AFAGH1 همین را صدا می‌زند.
 *  برای پشتیبان‌های قدیمی age/gpg این ابزار رد می‌کند (خروج ۲).
 * ════════════════════════════════════════════════════════════════════════
 */
import { decryptFile, isEncryptedFile, backupKeyFromEnv } from './lib/backup-crypto.mjs';

const [inFile, outArg] = process.argv.slice(2);
if (!inFile || !outArg) {
  console.error('استفاده: AFAGH_BACKUP_ENC_KEY=… node scripts/decrypt-backup.mjs <in.dump.enc> <out.dump | ->');
  process.exit(2);
}
if (!isEncryptedFile(inFile)) {
  console.error(`❌ ${inFile} با قالب AFAGH1 رمز نشده است (شاید پشتیبان قدیمی age/gpg باشد).`);
  process.exit(2);
}
const key = backupKeyFromEnv();
if (!key) {
  console.error('❌ AFAGH_BACKUP_ENC_KEY تنظیم نشده — بدون کلید، پشتیبان باز نمی‌شود.');
  process.exit(2);
}

try {
  if (outArg === '-') {
    await decryptFile(inFile, process.stdout, key);
    process.exit(0);
  }
  const { bytes } = await decryptFile(inFile, outArg, key);
  console.log(`✅ بازگشایی شد: ${outArg} (${(bytes / 1048576).toFixed(2)}MB)`);
} catch (err) {
  console.error('❌ بازگشایی ناموفق (کلید نادرست یا فایل دست‌خورده):', err.message);
  process.exit(1);
}
