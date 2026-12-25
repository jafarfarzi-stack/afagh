-- 0187: حذف ستون خام nationalCode از users (cutover کامل PII)
-- ────────────────────────────────────────────────────────────────────
-- پیش‌شرط (انجام‌شده روی پروداکشن): backfill کامل Enc/BlindIndex
-- (users.nationalCode: ‏1735 ← 0 باقی‌مانده) و مهاجرت همهٔ مسیرهای خواندن/
-- نوشتن/جستجو به Enc/BlindIndex. جستجوی جزئی و مرتب‌سازی با کد ملی حذف شده‌اند.
-- یکتایی هویت (کد ملی + دانشگاه) روی شاخص کور بازتعریف می‌شود.
-- درون‌ریزی idempotent است (IF EXISTS / IF NOT EXISTS).

-- ۱) یکتایی جدید روی شاخص کور (فقط ردیف‌های دارای شاخص؛ NULL مستثناست)
CREATE UNIQUE INDEX IF NOT EXISTS "uq_users_nc_blind_uni"
  ON "users" ("nationalCodeBlindIndex", "universityId")
  WHERE "nationalCodeBlindIndex" IS NOT NULL;

-- ۲) حذف یکتایی و ایندکس قدیمی روی ستون خام
ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "uq_users_nc_uni";
DROP INDEX IF EXISTS "uq_users_nc_uni";
DROP INDEX IF EXISTS "idx_users_nc_blind";

-- ۳) حذف ستون خام
ALTER TABLE "users" DROP COLUMN IF EXISTS "nationalCode";
