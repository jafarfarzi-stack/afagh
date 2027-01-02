/**
 * رگرسیون موج بهبود عملیاتی UX آزمون آنلاین (۲۰۲۷-۰۱)
 * جستجو/فیلتر در سه کارتابل، توقف poll مخفی، debounce بافر محلی،
 * اتصال هاب استاد و حذف کارت‌های تکراری، دسته‌بندی بانک سؤال.
 */
import { readFileSync } from 'node:fs';

let pass = 0;
let fail = 0;
const ok = (name: string, cond: boolean, detail = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.error(`  ✗ ${name}${detail ? `\n      ${detail}` : ''}`); }
};
const read = (p: string): string => readFileSync(p, 'utf8');

const STUDENT = read('src/app/student/online-exams/StudentExamsClient.tsx');
const RUNNER = read('src/app/student/online-exams/attempt/[attemptId]/AttemptRunner.tsx');
const GRADING = read('src/app/admin/online-exams/[id]/grading/GradingClient.tsx');
const MONITOR = read('src/app/admin/online-exams/[id]/monitor/MonitorClient.tsx');
const PROF_DASH = read('src/app/professor/page.tsx');
const PROF_HUB = read('src/app/professor/online-exams/page.tsx');
const QBANK = read('src/app/admin/question-bank/QuestionBankClient.tsx');

console.log('\n۱) فهرست آزمون‌های دانشجو — جستجو، فیلتر وضعیت و نمایش یکسان نمره');
{
  ok('جستجوی عنوان/درس وجود دارد', /placeholder="جستجوی عنوان یا درس…"/.test(STUDENT));
  ok('فیلتر وضعیت (همه/در جریان/تمام‌شده) وجود دارد', /statusTab.*'ALL' \| 'LIVE' \| 'DONE'/.test(STUDENT));
  ok('نرمال‌سازی ارقام فارسی/عربی در جستجو', /normalizeSearch/.test(STUDENT) && /\[۰-۹\]/.test(STUDENT));
  ok('نمای موبایل نمره + درصد را با هم نشان می‌دهد', /نمره: \{r\.lastScore \?\? '—'\}/.test(STUDENT));
  ok('نمای دسکتاپ هم نمره + درصد را با هم نشان می‌دهد', /· نمره \{r\.lastScore \?\? '—'\}/.test(STUDENT));
  ok('شمارش نتایج فیلترشده نمایش داده می‌شود', /\{listed\.length\} آزمون/.test(STUDENT));
}

console.log('\n۲) رانر آزمون — تایمر ساعت‌دار و debounce بافر محلی');
{
  ok('تایمر بیش از یک ساعت با hh:mm:ss نمایش داده می‌شود', /h > 0\s*\n\s*\?\s*`\$\{h\}:/.test(RUNNER));
  ok('persistLocal با تأخیر (۶۰۰ms) زمان‌بندی می‌شود', /persistTimerRef/.test(RUNNER) && /, 600\)/.test(RUNNER));
  ok('setAnswer از persist زمان‌بندی‌شده استفاده می‌کند (نه مستقیم)',
    /setAnswers\(answersRef\.current\);\s*\n\s*setDirtyCount\(dirtyRef\.current\.size\);\s*\n\s*schedulePersist\(\);/.test(RUNNER));
  ok('بافر فقط برای آزمون بدون نظارت فعال است (رفتار قبلی حفظ شده)',
    /localBufferAllowedRef\.current = d\.lockdown\?\.policy\?\.level === 'NONE'/.test(RUNNER));
}

console.log('\n۳) صف تصحیح استاد — جستجو و شمارش در انتظار');
{
  ok('جستجوی نام/کد دانشجو در صف تصحیح', /placeholder="جستجوی نام یا کد دانشجو…"/.test(GRADING));
  ok('جدول صف از ردیف‌های فیلترشده استفاده می‌کند', /filteredRows\.filter\(r => queueFilter/.test(GRADING));
  ok('شمارش صف فیلترشده نمایش داده می‌شود', /\{filteredRows\.length\} تلاش/.test(GRADING));
  ok('هدر تصحیح، شمارش سؤال‌های در انتظار تصحیح دستی را نشان می‌دهد',
    /\{a\.pendingManual\} سؤال در انتظار تصحیح دستی/.test(GRADING));
}

console.log('\n۴) پایش زنده — جستجو و توقف poll در تب مخفی');
{
  ok('جستجوی نام/کد دانشجو در پایش', /placeholder="جستجوی نام یا کد دانشجو…"/.test(MONITOR));
  ok('poll در تب مخفی متوقف می‌شود', /if \(!document\.hidden\) void refresh\(\)/.test(MONITOR));
  ok('با بازگشت به تب، تازه‌سازی فوری انجام می‌شود',
    /document\.addEventListener\('visibilitychange', onVis\)/.test(MONITOR)
    && /const onVis = \(\) => \{ if \(!document\.hidden\) void refresh\(\); \};/.test(MONITOR));
  ok('فیلتر جستجو بعد از فیلترهای وضعیت اعمال می‌شود', /const q = normalizeSearch\(search\);/.test(MONITOR));
}

console.log('\n۵) هاب استاد — اتصال داشبورد و حذف کارت‌های تکراری');
{
  ok('کارت داشبورد استاد به هاب /professor/online-exams می‌رود', /href: '\/professor\/online-exams'/.test(PROF_DASH));
  ok('کارت‌های هاب دیگر به لنگرهای تکراری یک صفحه باز نمی‌شوند',
    !/#new-exam|#exams/.test(PROF_HUB));
  ok('هر مقصد در هاب استاد یکتاست', (() => {
    const hrefs = [...PROF_HUB.matchAll(/href: '([^']+)'/g)].map(m => m[1]);
    return new Set(hrefs).size === hrefs.length && hrefs.length === 4;
  })());
  ok('کارت اعتراض و بازبینی در هاب اضافه شده', /\/admin\/exam-reviews/.test(PROF_HUB));
}

console.log('\n۶) بانک سؤال — نمای دسته‌بندی‌شده پیش‌فرض');
{
  ok('نمای گروه‌بندی‌شده پیش‌فرض است', /useState<'grouped' \| 'flat'>\('grouped'\)/.test(QBANK));
  ok('سه بعد گروه‌بندی: بانک/نوع/موضوع', /'bank' \| 'type' \| 'topic'/.test(QBANK));
  ok('هر گروه با شمارش سؤال نمایش داده می‌شود', /\{gItems\.length\} سؤال/.test(QBANK));
  ok('ردیف سؤال بین دو نما مشترک است (rowFor)', /const rowFor = \(it/.test(QBANK)
    && /shown\.map\(it => rowFor\(it\)\)/.test(QBANK));
  ok('گروه‌ها collapsible هستند و گروه‌های کم به‌صورت باز', /<details key=\{gKey\}/.test(QBANK)
    && /open=\{grouped\.length <= 3\}/.test(QBANK));
}

console.log('\n۷) طرح سریع سؤال برای استاد (سؤال مشابه)');
{
  ok('اکشن «مشابه» در ردیف سؤال وجود دارد', /cloneAsNew\(it\)/.test(QBANK) && />مشابه</.test(QBANK));
  ok('کلون سؤال جدید است (id=0) و صورت سؤال خالی می‌شود',
    /id: 0,/.test(QBANK) && /stem: '',/.test(QBANK));
  ok('نوع، بارم و بانک/درس از الگو حفظ می‌شود', /const base = draftFrom\(it\);/.test(QBANK)
    && /\.\.\.base,/.test(QBANK));
  ok('کلید پاسخ گزینه‌ای حفظ و متن گزینه‌ها خالی می‌شود', /options: base\.options\.map\(o => \(\{ \.\.\.o, body: '', matchKey: '' \}\)\)/.test(QBANK));
  ok('وضعیت کلون همیشه پیش‌نویس است', /status: 'DRAFT',/.test(QBANK));
}

console.log(`\nنتیجه: ${pass} موفق، ${fail} ناموفق`);
if (fail) process.exit(1);
