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
ok('ذخیرهٔ description در saveExamSettingsAction', /description: \(input\.description \?\? ''\)\.trim\(\) \|\| null/.test(actions));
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

console.log(`\nنتیجه: ${pass} گذشت، ${fail} شکست`);
if (fail) process.exit(1);
