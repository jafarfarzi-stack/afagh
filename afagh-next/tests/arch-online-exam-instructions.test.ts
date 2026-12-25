/**
 * نگهبان قرارداد «توضیحات صفحهٔ اول آزمون» و «تفکیک دروس بر اساس کد گروه»:
 *     npx tsx tests/arch-online-exam-instructions.test.ts
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let pass = 0;
let fail = 0;
const ok = (name: string, cond: boolean, detail = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.error(`  ✗ ${name}${detail ? `\n      ${detail}` : ''}`); }
};

const actions = read('src/app/admin/online-exams/actions.ts');
const settings = read('src/lib/online-exam-builder.ts');
const engine = read('src/lib/online-exam-attempt-engine.ts');
const runner = read('src/app/student/online-exams/attempt/[attemptId]/AttemptRunner.tsx');
const studio = read('src/components/QuestionAuthoringStudio.tsx');
const examBuilder = read('src/app/admin/online-exams/[id]/ExamBuilderClient.tsx');
const examPage = read('src/app/admin/online-exams/[id]/page.tsx');
const importRoute = read('src/app/api/admin/question-bank/import/route.ts');
const importLib = read('src/lib/online-exam-import.ts');
const authoringLib = read('src/lib/online-exam-authoring.ts');

console.log('\n۱) توضیحات آزمون (جدای از راهنمای تک‌تک سؤال‌ها)');
ok('پارس «توضیحات» در ورودی تنظیمات آزمون', /description\?: string/.test(settings));
ok('ذخیرهٔ description در saveExamSettingsAction', /description: \(normalized\.description \?\? ''\)\.trim\(\) \|\| null/.test(actions));
ok('اکشن مستقل ذخیرهٔ توضیحات از موتور طرح سؤال', /export async function saveExamInstructionsAction/.test(actions));
ok('صفحهٔ سازنده description را از سرور می‌گیرد', /description: exam\.description/.test(examPage));
ok('موتور طرح سؤال پس از سؤال‌ها «آیا توضیحی هست؟» می‌پرسد',
  /آیا توضیحی برای صفحهٔ اول آزمون دارید\؟/.test(studio));
ok('موتور طرح سؤال توضیحات را ذخیره می‌کند', /saveInstructions/.test(studio));
ok('موتور آزمون description را به وضعیت تلاش برمی‌گرداند', /description: exam\.description \?\? null/.test(engine));
ok('فهرست آزمون‌های دانشجو description را select می‌کند', /e\."description"/.test(engine));
ok('صفحهٔ اول آزمون description را نمایش می‌دهد',
  /idx === 0 && data\.exam\.description\?\.trim\(\)/.test(runner));

console.log('\n۲) کد درس قابل تایپ + حساسیت به کد گروه');
ok('فیلد کد درس قابل تایپ است (input + datalist)', /list="afagh-course-codes"/.test(studio));
ok('فیلد کد گروه آموزشی در موتور طرح سؤال', /courseGroup/.test(studio));
ok('پارس‌کننده ستون «کد گروه» را می‌شناسد', /courseGroupRef: at\(idx\.group\)/.test(importLib));
ok('ردیف خروجی موتور طرح سؤال شامل کد گروه است', /d\.courseGroup, d\.status/.test(authoringLib));
ok('ایمپورت دروس را با departmentId محدود می‌کند', /deptIds\.has\(c\.departmentId\)/.test(importRoute));
ok('ایمپورت کد گروه را از departments.departmentCode حل می‌کند', /deptByCode\.get\(norm\(q\.courseGroupRef\)\)/.test(importRoute));
ok('صفحهٔ بانک و سازنده فهرست دروس را همراه کد گروه می‌دهند',
  /groupCode: departments\.departmentCode/.test(examPage) && /groupCode: departments\.departmentCode/.test(read('src/app/admin/question-bank/page.tsx')));
ok('سازندهٔ آزمون فهرست دروس را به موتور طرح سؤال می‌دهد',
  /courses=\{courses \?\? \[\]\}/.test(examBuilder));

console.log('\n۳) برچسب فارسی گزینه‌ها و تقویم شمسی');
const optionLib = read('src/lib/option-labels.ts');
const jalali = read('src/components/JalaliDateTimeInput.tsx');
const bankClient = read('src/app/admin/question-bank/QuestionBankClient.tsx');
const grading = read('src/app/admin/online-exams/[id]/grading/GradingClient.tsx');
const labels = read('src/lib/online-exam-labels.ts');
ok('حروف فارسی گزینه‌ها تعریف شده (الف..ز)', /PERSIAN_OPTION_LETTERS = \['الف', 'ب', 'ج', 'د', 'ه', 'و', 'ز'/.test(optionLib));
ok('موتور طرح سؤال گزینه‌ها را فارسی نشان می‌دهد', /گزینه \{optionLabelByIndexFa\(i\)\}/.test(studio));
ok('راهنمای کلید در موتور طرح سؤال فارسی است', /مثلاً الف یا الف,ب/.test(authoringLib));
ok('بانک سؤال گزینه‌ها را فارسی نشان می‌دهد', /optionLabelByIndexFa\(i\)/.test(bankClient));
ok('صفحهٔ تصحیح کلید را فارسی نشان می‌دهد', /formatAnswerKeyFa\(q\.correctLabels\)/.test(grading));
ok('گزینه‌های آزمون دانشجو حرف فارسی دارند', /optionLabelFa\(o\.label\)/.test(runner));
ok('تقویم شمسی داخلی در ورودی تاریخ/ساعت', /FA_MONTHS/.test(jalali) && /WEEKDAYS/.test(jalali) && /type="time"/.test(jalali));
ok('تقویم شمسی دیگر از input تاریخ میلادی مرورگر استفاده نمی‌کند', !/type="date"/.test(jalali));

console.log('\n۴) اصطلاح‌شناسی و ویزارد');
ok('«استخر» در برچسب ساختار به «انتخاب تصادفی سؤال» تغییر کرد', /POOLED: 'انتخاب تصادفی سؤال'/.test(labels));
ok('«per دانشجو» حذف شده است', !/per دانشجو/.test(examBuilder));
ok('حالت کشیدن سؤال به تفکیک هر دانشجو توضیح فارسی دارد', /هر دانشجو جداگانه/.test(examBuilder) && /یکسان برای همه/.test(examBuilder));
ok('مرحلهٔ بخش‌ها/انتخاب تصادفی فقط با ساختار بخش‌دار نمایش داده می‌شود',
  /showSectionsStep = f\.structureMode === 'SECTIONED'/.test(examBuilder) && /step === SEQ\.sections/.test(examBuilder));
ok('پیش‌فرض ماتریس بازخورد تعریف و استفاده شد',
  /DEFAULT_REVIEW_MATRIX/.test(labels) && /DEFAULT_REVIEW_MATRIX/.test(examBuilder));
ok('گزینهٔ انتخاب گروه در فرم‌ها نام درس + گروه را نشان می‌دهد', /\{g\.courseTitle\} — گروه \{o\.groupNumber\}/.test(examPage));
ok('ورودی عنوان کپی دیگر با عنوان آزمون پرنما نیست', !/placeholder=\{exam\.title\}/.test(examPage));

console.log('\n۵) قواعد آزمون رسمی و زمان برنامه‌ریزی (تنظیمات مدیر)');
const settingsDefs = read('src/lib/settings.ts');
const builderLib = read('src/lib/online-exam-builder.ts');
ok('تنظیم انواع آزمون رسمی در تنظیمات مدیر', /ONLINE_EXAM_FORMAL_TYPES/.test(settingsDefs));
ok('تنظیم انواع آزمون با زمان از برنامه‌ریزی در تنظیمات مدیر', /ONLINE_EXAM_PLANNING_TYPES/.test(settingsDefs));
ok('گروه «آزمون آنلاین» در فهرست گروه‌های تنظیمات دیده می‌شود', /'آزمون آنلاین'/.test(settingsDefs));
ok('اکشن تنظیمات، قواعد رسمی و زمان برنامه‌ریزی را اعمال می‌کند',
  /normalizeFormalExamSettings\(effectiveInput, formalTypes\)/.test(actions)
  && /schedules\.scheduleType, 'EXAM'/.test(actions)
  && /plannedStartText\(slot\?\.examDate, slot\?\.startTime\)/.test(actions));
ok('اکشن تنظیمات مهلت شبکه/جزء کارنامه را فقط برای مدیر تغییر می‌دهد',
  /isPrivileged\(user\) \? Math\.round\(normalized\.graceSeconds\) : exam\.graceSeconds/.test(actions)
  && /isPrivileged\(user\) \? normalized\.gradeComponent : exam\.gradeComponent/.test(actions));
ok('صفحهٔ سازنده سیاست‌ها و زمان برنامه‌ریزی را به کلاینت می‌دهد',
  /formalTypes=\{formalTypes\}/.test(examPage) && /planningTypes=\{planningTypes\}/.test(examPage) && /plannedStart=\{plannedStart\}/.test(examPage));
ok('کلاینت: نوع رسمی تلاش/تحویل/پایان را قفل می‌کند',
  /const isFormalExam = formalTypes\.includes\(f\.examType\)/.test(examBuilder)
  && /attemptsAllowed: isFormalExam \? 1 : Number\(f\.attemptsAllowed\)/.test(examBuilder)
  && /disabled=\{!editable \|\| isFormalExam\}/.test(examBuilder)
  && /disabled=\{!editable \|\| lockEnd\}/.test(examBuilder));
ok('کلاینت: زمان شروع برنامه‌ریزی‌شده قفل است', /disabled=\{!editable \|\| lockStart\}/.test(examBuilder));
ok('کلاینت: مهلت شبکه و جزء کارنامه فقط برای مدیر نمایش داده می‌شود',
  /canApprove && \(\s*<label[^>]*title="زمان اضافه/.test(examBuilder)
  && /canApprove && \(\s*<label[^>]*>\s*جزء کارنامه/.test(examBuilder));
ok('راهنمای تغییر سیاست در تنظیمات مدیر', /href="\/admin\/settings"/.test(examBuilder));

console.log(`\nنتیجه: ${pass} گذشت، ${fail} شکست`);
if (fail) process.exit(1);
