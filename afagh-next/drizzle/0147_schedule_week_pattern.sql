-- الگوی هفته برای جلسات کلاس: هر هفته / فرد / زوج
ALTER TABLE "schedules" ADD COLUMN IF NOT EXISTS "weekPattern" varchar(10) DEFAULT 'EVERY';
