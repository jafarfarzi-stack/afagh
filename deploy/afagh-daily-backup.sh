#!/bin/bash
# پشتیبان‌گیری روزانهٔ پایگاه دادهٔ آفاق — رمزگذاری‌شده با AFAGH1 (AES-256-GCM)
#
# چرا بازنویسی شد (اقدام ۶ بازبینی):
#   نسخهٔ قبلی با «docker exec afagh_pg pg_dump» دامپ خام می‌گرفت و همان متن
#   خوانا را در /var/backups/afagh-host می‌گذاشت — یعنی رمزگذاری‌نشده و با
#   قالبی متفاوت از زنجیرهٔ فعال (backup-db.mjs). این نسخه همان مسیر تست‌شدهٔ
#   migrator را صدا می‌زند: pg_dump -Fc → رمزنگاری AFAGH1 → راستی‌آزمایی
#   رفت‌وبرگشت (pg_restore --list) → حذف متن خام → .sha256 + LATEST.
#
# پیش‌نیاز: AFAGH_BACKUP_ENC_KEY در /root/afagh/.env (compose آن را به migrator می‌دهد).
# بدون کلید، backup-db.mjs در پروداکشن fail-closed است و این اسکریپت هم شکست می‌خورد.
#
# متغیرهای قابل تنظیم: AFAGH_APP_DIR (پیش‌فرض /root/afagh)،
#   AFAGH_HOST_BACKUP_DIR (پیش‌فرض /var/backups/afagh-host)، AFAGH_BACKUP_LOG.
set -euo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

APP_DIR="${AFAGH_APP_DIR:-/root/afagh}"
DEST="${AFAGH_HOST_BACKUP_DIR:-/var/backups/afagh-host}"
LOG="${AFAGH_BACKUP_LOG:-/var/log/afagh-daily-backup.log}"

mkdir -p "$DEST"
chmod 700 "$DEST"
exec >>"$LOG" 2>&1
echo "[$(date -Is)] start daily backup (AFAGH1 encrypted)"

cd "$APP_DIR"

# ۱) پشتیبان رمزگذاری‌شده در volume afagh_backups (همان مسیر «make backup»)
#    خروجی: /backups/afagh-<stamp>.dump.enc + .sha256 + LATEST
docker compose run --rm --no-deps \
  -e AFAGH_BACKUP_DIR=/backups \
  migrator node scripts/backup-db.mjs

# ۲) کپی نسخه‌های رمزگذاری‌شده به دیسک میزبان.
#    محتویات volume فقط *.dump.enc / *.sha256 / LATEST است؛ متن خام هرگز آن‌جا نمی‌ماند.
docker compose run --rm --no-deps migrator sh -c 'cd /backups && tar cf - .' \
  | tar xf - -C "$DEST"

# ۳) نگهداری ۷ روز اخیر (نسخه‌های رمزگذاری‌شده + امضا)
find "$DEST" -maxdepth 1 -type f -name 'afagh-*.dump.enc' -mtime +7 -delete
find "$DEST" -maxdepth 1 -type f -name 'afagh-*.dump.enc.sha256' -mtime +7 -delete
# پاک‌سازی بقایای نسخه‌های قدیمیِ رمزگذاری‌نشده (اگر از قبل مانده باشند)
find "$DEST" -maxdepth 1 -type f -name 'afagh-*.dump' -mtime +7 -delete
find "$DEST" -maxdepth 1 -type f -name 'afagh-*.dump.sha256' -mtime +7 -delete

LATEST_FILE="$(cat "$DEST/LATEST" 2>/dev/null || true)"
echo "[$(date -Is)] done: ${LATEST_FILE:-هیچ پشتیبانی یافت نشد} ($(stat -c%s "$LATEST_FILE" 2>/dev/null || echo 0) bytes)"
