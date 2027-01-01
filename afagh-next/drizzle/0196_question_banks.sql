-- 0196: بانک‌های سؤال برای درس‌های خاص (question banks)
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

-- RLS هم‌ارز qbi_owner_rw روی question_bank_items: فقط مالک/سازنده یا مدیر.
DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'afagh_app') THEN
    EXECUTE 'ALTER TABLE "question_banks" ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS qb_owner_rw ON "question_banks"';
    EXECUTE $sql$
      CREATE POLICY qb_owner_rw ON "question_banks" FOR ALL TO afagh_app
        USING (
          EXISTS (SELECT 1 FROM "user_roles" ur JOIN "roles" r ON r."id" = ur."roleId"
                  WHERE ur."userId" = nullif(current_setting('app.user_id', true), '')::int
                    AND r."code" IN ('ADMIN', 'EDU_EXPERT', 'VICE_EDU'))
          OR "ownerStaffId" IN (SELECT st."id" FROM "staff" st
                                WHERE st."userId" = nullif(current_setting('app.user_id', true), '')::int)
          OR "createdByUserId" = nullif(current_setting('app.user_id', true), '')::int
        )
        WITH CHECK (
          EXISTS (SELECT 1 FROM "user_roles" ur JOIN "roles" r ON r."id" = ur."roleId"
                  WHERE ur."userId" = nullif(current_setting('app.user_id', true), '')::int
                    AND r."code" IN ('ADMIN', 'EDU_EXPERT', 'VICE_EDU'))
          OR "ownerStaffId" IN (SELECT st."id" FROM "staff" st
                                WHERE st."userId" = nullif(current_setting('app.user_id', true), '')::int)
          OR "createdByUserId" = nullif(current_setting('app.user_id', true), '')::int
        )
    $sql$;
    EXECUTE 'GRANT SELECT ON "question_banks" TO afagh_app';
  END IF;
END $do$;
