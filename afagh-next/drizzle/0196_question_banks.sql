-- 0194: بانک‌های سؤال برای درس‌های خاص (question banks)
-- اضافه شدن موجودیت بانک (پوشه/مجموعه) و اتصال سؤال‌ها به بانک.

CREATE TABLE IF NOT EXISTS "question_banks" (
  "id" serial PRIMARY KEY,
  "universityId" integer REFERENCES "universities"("id"),
  "courseId" integer REFERENCES "courses"("id"),
  "ownerStaffId" integer REFERENCES "staff"("id"),
  "name" varchar(200) NOT NULL,
  "description" text,
  "isActive" smallint NOT NULL DEFAULT 1,
  "createdByUserId" integer REFERENCES "users"("id"),
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_qb_owner_course" ON "question_banks" ("ownerStaffId", "courseId");
CREATE INDEX IF NOT EXISTS "idx_qb_university" ON "question_banks" ("universityId");

ALTER TABLE "question_bank_items"
  ADD COLUMN IF NOT EXISTS "bankId" integer REFERENCES "question_banks"("id") ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS "idx_qbi_bank" ON "question_bank_items" ("bankId");
