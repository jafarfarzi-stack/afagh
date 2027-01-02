/**
 * ════════════════════════════════════════════════════════════════════════
 *  گارد راچت پوشش RLS مسیرهای خواندن پورتال‌ها (اقدام ۱ موج ۲)
 *
 *  چرا وجود دارد:
 *    اسکریپت rls-coverage-audit.mjs ممیزی ایستای مسیرهای خواندن دانشجو/استاد
 *    است (بدون DB): هر خواندن دادهٔ خصوصی باید یا زیر withUserRls با سیاست
 *    معتبر باشد (covered-by-rls) یا با فیلتر مالکیت مبتنی بر نشست
 *    (app-isolated-audited). هیچ مسیر «needs-review» یا «unscoped بدون
 *    توجیه» نباید وجود داشته باشد. این تست همان نتیجه را قفل می‌کند تا
 *    مسیر تازهٔ بدون scope بی‌سروصدا اضافه نشود و پوشش فقط رو به بالا برود.
 *  بدون نیاز به DB/Redis.
 * ════════════════════════════════════════════════════════════════════════
 */
import assert from 'node:assert/strict';
import { runRlsCoverageAudit } from '../scripts/rls-coverage-audit.mjs';

let pass = 0;
let fail = 0;
const ok = (cond: unknown, msg: string) => {
  if (cond) { pass++; console.log('  ✓ ' + msg); }
  else { fail++; console.error('  ✗ ' + msg); }
};

const report = runRlsCoverageAudit();
const s = report.summary;
const rc = s.riskCounts;

console.log(`\n══ RLS audit: entry=${s.entryFilesScanned} readPaths=${s.dbReadPathsAudited} `
  + `covered=${rc['covered-by-rls']} appIsolated=${rc['app-isolated-audited']} needsReview=${rc['needs-review']} `
  + `unscoped=${s.unmitigatedUnscopedCount} safety=${s.rlsSafetyIssueCount} ══`);

// ── ۱) صفر بودن ریسک‌های باز (ثابت اصلی) ──
ok(s.unmitigatedUnscopedCount === 0,
  'صفر خواندن unscoped بدون توجیه روی استخر owner');
ok(s.rlsSafetyIssueCount === 0,
  'صفر نقص ایمنی withUserRls (ست‌شدن app.user_id / گرنت‌ها / سیاست‌ها)');
ok(rc['needs-review'] === 0,
  'صفر مسیر نیازمند بازبینی (needs-review)');
ok(report.unmitigatedUnscoped.length === 0,
  'فهرست تفصیلی unscoped خالی است');

// ── ۲) هر مسیر خوانده‌شده طبقه‌بندی شده (بدون مسیر گم‌شده) ──
const classified = rc['covered-by-rls'] + rc['app-isolated-audited'] + rc['needs-review'];
ok(classified === s.dbReadPathsAudited,
  `مجموع طبقه‌بندی‌ها (${classified}) = کل مسیرهای خواندن (${s.dbReadPathsAudited})`);

// ── ۳) راچت: تعداد فایل‌های ورودی پورتال نباید کوچک شود ──
ok(s.entryFilesScanned >= 125,
  `فایل‌های ورودی پورتال ≥ 125 (فعلی: ${s.entryFilesScanned}) — کوچک‌شدن = حذف پوشش`);
ok(s.dbReadPathsAudited >= 46,
  `مسیرهای خواندن ممیزی‌شده ≥ 46 (فعلی: ${s.dbReadPathsAudited})`);

// ── ۴) مسیرهای تحت پوشش RLS واقعاً وجود دارند (ادعای پوشش توخالی نیست) ──
ok(rc['covered-by-rls'] >= 3,
  `حداقل ۳ فایل پورتال با پوشش کامل withUserRls (فعلی: ${rc['covered-by-rls']})`);

console.log(`\n${fail === 0 ? '✅' : '❌'} arch-rls-coverage.test.ts — pass=${pass} fail=${fail}`);
process.exit(fail === 0 ? 0 : 1);
