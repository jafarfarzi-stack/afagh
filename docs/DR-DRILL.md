# تمرین بازیابی پشتیبان (DR Drill) — آفاق ERP

## هدف
اثبات اینکه پشتیبان‌های گرفته‌شده **قابل بازگردانی** هستند و پس از بازگردانی RLS و دادهٔ حساس دست‌نخورده می‌مانند.

## RPO / RTO
- **RPO (نقطهٔ بازیابی):** ≤ ۲۴ ساعت (پشتیبان روزانهٔ خودکار توسط migrator + پشتیبان دستی قبل از هر استقرار).
- **RTO (زمان بازگردانی):** ≤ ۲ ساعت برای بازگردانی کامل پایگاه داده + سرویس.

## دورهٔ تمرین
- **سه‌ماهه** (فصلی) — حداقل یک بار در هر فصل.
- پس از هر تغییر عمدهٔ اسکیما (مهاجرت Drizzle) یک تمرین اضافی.

## زنجیرهٔ فعال پشتیبان (وضعیت پس از اقدام ۶)
- **تولید:** `make backup` (یا `docker compose run --rm --no-deps -e AFAGH_BACKUP_DIR=/backups migrator node scripts/backup-db.mjs`) →
  `pg_dump -Fc` → **رمزگذاری AFAGH1 (AES-256-GCM)** → راستی‌آزمایی رفت‌وبرگشت با `pg_restore --list` → حذف متن خام →
  `afagh-<stamp>.dump.enc` + `.sha256` + `LATEST` در volume `afagh_backups`.
- **راستی‌آزمایی:** `make verify-backup` → sha256 + رمزگشایی AFAGH1 + `pg_restore --list`.
- **تمرین بازیابی:** `make drill` یا `make drill-evidence` (شواهد را در `docs/dr-drill-evidence/` بایگانی می‌کند).
- **cron روزانهٔ میزبان:** [`deploy/afagh-daily-backup.sh`](../deploy/afagh-daily-backup.sh) همان مسیر migrator را صدا می‌زند و فقط
  نسخه‌های رمزگذاری‌شده را در `/var/backups/afagh-host` می‌گذارد (متن خام روی میزبان نمی‌ماند).
- **قالب‌های قدیمی:** `scripts/phase5/backup-encrypt.sh` (age/gpg) و دامپ‌های `.dump` سادهٔ قبل از این تغییر فقط برای
  بازگشایی آرشیوهای قدیمی پشتیبانی می‌شوند؛ زنجیرهٔ فعال دیگر از آن‌ها استفاده نمی‌کند.

## پیش‌نیازها
- `pg_dump` / `pg_restore` / `psql` روی سرور (در ایمیج migrator نصب‌اند).
- **کلید رمزنگاری `AFAGH_BACKUP_ENC_KEY`** — در پروداکشن اجباری است (بدون آن `backup-db.mjs` با `AFAGH_REQUIRE_BACKUP=1`
  fail-closed می‌شود). نسخهٔ پشتیبان کلید باید در گاوصندوق/مدیر رمز **جدا از سرور** نگهداری شود؛ گم‌شدن آن یعنی
  پشتیبان‌های رمزگذاری‌شده قابل بازگشایی نیستند.
- `age` / `AGE_RECIPIENT` یا `gpg` فقط برای پشتیبان‌های قدیمی‌تر (نه زنجیرهٔ فعال) لازم است.
- یک کپی off-host از پشتیبان (S3/MinIO دیگر یا NAS) — هرگز فقط روی همان سرور.

## مراحل تمرین (Quarterly)
1. **انتخاب پشتیبان:** آخرین `afagh-*.dump.enc` (یا `.dump` قدیمی).
2. **انتقال off-host → سرور تمرین** (یا همان سرور در دیتابیس scratch).
3. **اجرای تمرین (روش توصیه‌شده — شواهد خودکار):**
   ```bash
   cd /root/afagh
   make drill-evidence
   # خروجی: docs/dr-drill-evidence/drill-<UTC>.log  (تاریخ، HEAD، نتیجهٔ بازگردانی، مقایسهٔ ردیف‌ها و RLS)
   ```
   روش دستی/با فایل مشخص:
   ```bash
   DATABASE_URL=postgres://.../afagh_prod \
   AFAGH_BACKUP_ENC_KEY=... \
   scripts/phase5/restore-drill.sh /path/to/afagh-YYYY-MM-DD.dump.enc
   ```
   > `restore-drill.sh` قالب را از امضای ابتدای فایل تشخیص می‌دهد: `AFAGH1` → رمزگشایی با
   > `node afagh-next/scripts/decrypt-backup.mjs`؛ در غیر این صورت شاخه‌های قدیمی age/gpg.
4. **بررسی یکپارچگی:**
   - شمار ردیف جدول‌های کلیدی (`users`, `students`, `staff`, `enrollments`, `financial_records`) با مبدأ برابر باشد.
   - RLS روی جدول‌های حساس فعال باشد.
   - یک نمونهٔ کاربری واقعی بتواند وارد شود و دادهٔ خود را ببیند.
5. **بازیابی سرویس:** تصویر قبلی + پایگاه بازگردانی‌شده → `docker compose up -d` → smoke test.
6. **شواهد (evidence):** گزارش را در `docs/dr-drill-evidence/` نگه دارید (خروجی `make drill-evidence` همین کار را می‌کند:
   تاریخ UTC، HEAD، خروجی کامل `verify-backup.mjs --restore-db afagh_drill`). گزارش باید تاریخ، نام پشتیبان،
   شمار ردیف‌ها، زمان بازگردانی و نتیجه را داشته باشد.

## بازگشایی دستی پشتیبان (برای بازیابی اضطراری)
```bash
AFAGH_BACKUP_ENC_KEY=... node afagh-next/scripts/decrypt-backup.mjs \
  /path/to/afagh-<stamp>.dump.enc /tmp/afagh.dump
# یا پایپ مستقیم:  ... decrypt-backup.mjs /path/...dump.enc - | pg_restore -d ...
```
قالب فایل: `"AFAGH1"` (۶ بایت) | `salt` (۱۶) | `iv` (۱۲) | `ciphertext` (n) | `tag` (۱۶).
کلید هر فایل از `HKDF-SHA256(AFAGH_BACKUP_ENC_KEY, salt, "afagh-backup-v1")` مشتق می‌شود؛ salt/IV در هر فایل تازه است.

## شکست تمرین
- اگر بازگردانی شکست خورد یا RLS فعال نشد → **حادثهٔ امنیتی** تلقی کنید.
- پشتیبان‌گیری و فرآیند restore را بلافاصله بازبینی کنید.
- تا رفع، هر استقرار را متوقف کنید.

## نکات امنیتی
- کلید رمزنگاری پشتیبان را در همان سرور ذخیره نکنید (فقط در `.env` سرور برای اجرای خودکار لازم است؛ نسخهٔ
  بازیابیِ کلید باید بیرون از سرور و در گاوصندوق باشد).
- دیتابیس scratch را همیشه پس از تمرین حذف کنید (اسکریپت این کار را می‌کند).
- هرگز `restore-drill.sh` را با نام پروداکشن به‌عنوان scratch اجرا نکنید — اسکریپت این حالت را رد می‌کند.
- پشتیبان رمزنشده را در مخزن گیت قرار ندهید؛ متن خام دامپ پس از رمزگذاری روی دیسک نمی‌ماند.
