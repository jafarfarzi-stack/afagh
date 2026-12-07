-- 0153 — لایهٔ کامنتگذاری بازبینی رابط (ReviewOverlay — حالت ?review=1)
-- فقط مسیر صفحه + سلکتور المان + متن کامنت؛ فقط ادمین از API آن استفاده میکند.
CREATE TABLE IF NOT EXISTS "ui_review_comments" (
  "id" serial PRIMARY KEY,
  "pageUrl" varchar(600) NOT NULL,
  "selector" text NOT NULL,
  "elementText" varchar(300),
  "comment" text NOT NULL,
  "authorUserId" integer REFERENCES "users"(id),
  "universityId" integer REFERENCES "universities"(id),
  "status" varchar(20) NOT NULL DEFAULT 'OPEN',
  "resolutionNote" text,
  "createdAt" timestamp NOT NULL DEFAULT now(),
  "resolvedAt" timestamp
);
CREATE INDEX IF NOT EXISTS "idx_ui_review_comments_status" ON "ui_review_comments" ("status");
