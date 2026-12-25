/**
 * نگهبان رگرسیون اصلاحات فوری P0 (بازبینی عمیق آزمون آنلاین):
 *     npx tsx tests/online-exam-p0-regression.test.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { plannedStartText, buildQuestionSnapshot, publishReadiness, validateExamSettings, type ExamSettingsInput } from '../src/lib/online-exam-builder.ts';
import { isExamEditableStatus } from '../src/lib/online-exam-status.ts';
import { parseQuestionImport, OPTION_LETTERS } from '../src/lib/online-exam-import.ts';
import { parseMoodleXml } from '../src/lib/moodle-xml-import.ts';
import { gradeAttempt, gradeQuestion } from '../src/lib/online-exam-grading.ts';
import { pickAttemptScore } from '../src/lib/online-exam-core.ts';
import { parseAnswerKeyStrict } from '../src/lib/option-labels.ts';
import { addMinutesToJalaliField, isoToJalaliField, jalaliFieldToIso } from '../src/lib/jalali-field.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let pass = 0;
let fail = 0;
const ok = (name: string, cond: boolean, detail = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.error(`  ✗ ${name}${detail ? `\n      ${detail}` : ''}`); }
};

console.log('\n۱) تاریخ شروع از برنامه‌ریزی (برچسب شمسی schedules.examDate)');
ok('برچسب شمسی خط‌تیره دوباره میلادی تلقی نمی‌شود', plannedStartText('1405-10-20', '09:00:00') === '1405/10/20 09:00');
ok('برچسب شمسی اسلش دوباره میلادی تلقی نمی‌شود', plannedStartText('1405/10/20', '09:00') === '1405/10/20 09:00');
ok('ارقام فارسی برچسب شمسی', plannedStartText('۱۴۰۵/۱۰/۲۰', '۰۹:۳۰') === '1405/10/20 09:30');
ok('ورودی میلادی قدیمی هم سازگار است', (plannedStartText('2026-12-25', '09:30') ?? '').endsWith(' 09:30') && !(plannedStartText('2026-12-25', '09:30') ?? '').startsWith('784'));

console.log('\n۲) انجماد آزمون در انتظار تأیید و یکی شدن انتشار/تأیید');
ok('فقط DRAFT قابل ویرایش است', isExamEditableStatus('DRAFT') && !isExamEditableStatus('PENDING_APPROVAL') && !isExamEditableStatus('PUBLISHED'));
const actions = read('src/app/admin/online-exams/actions.ts');
ok('publishExamAction و approveExamAction هر دو هستهٔ مشترک snapshot/اعتبارسنجی را صدا می‌زنند',
  (actions.match(/materializeAndValidateExam\(tx, exam,/g) ?? []).length === 2);
ok('کلاینت سازنده فقط در DRAFT قابل ویرایش است',
  /const editable = exam\.status === 'DRAFT';/.test(read('src/app/admin/online-exams/[id]/ExamBuilderClient.tsx')));

console.log('\n۳) قفل اتمی ذخیرهٔ پاسخ پس از ارسال آزمون');
const engine = read('src/lib/online-exam-attempt-engine.ts');
ok('CTE قفل ردیف تلاش با for update و وضعیت IN_PROGRESS دارد',
  /att_lock as \(\s*select "id" from "online_exam_attempts"[\s\S]*?"status" = 'IN_PROGRESS'\s*for update/.test(engine));
ok('آپدیت answerJson داخل aq_upd هم شرط exists(att_lock) را دارد',
  /update "online_exam_attempt_questions" aq[\s\S]*?and exists \(select 1 from att_lock\)[\s\S]*?returning 1 as ok/.test(engine));
ok('بستن تلاش کد و پیام جدا از STALE_ANSWER برمی‌گرداند',
  /code: 'ATTEMPT_CLOSED'/.test(engine));

console.log('\n۴) بستن نشت محتوای سؤال هنگام contentLocked');
ok('صفحهٔ سازنده فهرست bank را در قفل محتوا به کلاینت نمی‌دهد',
  /const bank = contentLocked \? \[\] : await db/.test(read('src/app/admin/online-exams/[id]/page.tsx')));
ok('انتخابگر بانک در قفل محتوا متن سؤال‌ها را رندر نمی‌کند',
  /contentLocked \? \(\s*<div className="rounded-lg border border-amber-300/.test(read('src/app/admin/online-exams/[id]/ExamBuilderClient.tsx')));
ok('getExamAnalysis متن snapshot را در حالت قفل پنهان می‌کند',
  /stem: contentLocked \? 'متن سؤال تا پایان پنجرهٔ آزمون پنهان است \(قفل محتوا\)' : snapshot\.stem/.test(read('src/lib/online-exam-grading-engine.ts')));

console.log('\n۵) سقف گزینه‌های ایمپورت (جلوگیری از label خالی undefined)');
const HEADERS = ['نوع سؤال', 'صورت سؤال', 'جفت ها', 'ترتیب صحیح'];
const manyPairs = Array.from({ length: OPTION_LETTERS.length + 2 }, (_, i) => `مورد${i}=پاسخ${i}`).join(';');
const manyOrder = Array.from({ length: OPTION_LETTERS.length + 2 }, (_, i) => `مرحله${i}`).join('|');
const csv = [
  HEADERS.join(','),
  `جورکردن,سؤال جورکردن طولانی,"${manyPairs}",`,
  `مرتب سازی,سؤال مرتب سازی طولانی,,"${manyOrder}"`,
].join('\n');
const parsed = parseQuestionImport('many.csv', Buffer.from(csv, 'utf8'));
ok('دو ردیف بیش از ۸ موردی رد می‌شوند', parsed.rows.length === 2 && parsed.rows.every(r => !r.ok && r.question === null),
  JSON.stringify(parsed.rows.map(r => ({ ok: r.ok, errors: r.errors }))));
ok('پیام خطای سقف جفت‌ها و مرتب‌سازی فارسی است',
  parsed.rows[0]?.errors.some(e => e.includes('۸')) && parsed.rows[1]?.errors.some(e => e.includes('۸')));

const mcAnswers = Array.from({ length: 10 }, (_, i) =>
  `<answer fraction="${i === 0 ? 100 : 0}" format="html"><text>گزینه ${i + 1}</text></answer>`).join('');
const mcXml = Buffer.from(
  `<quiz><question type="multichoice"><questiontext format="html"><text>سؤال با ده گزینه</text></questiontext><single>true</single>${mcAnswers}</question></quiz>`,
  'utf8',
);
const moodleMc = parseMoodleXml(mcXml).rows;
ok('چندگزینه‌ای ۱۰ گزینه‌ای مودل رد می‌شود و label تعریف‌نشده ندارد',
  moodleMc.length === 1 && !moodleMc[0]!.ok && moodleMc[0]!.question === null && moodleMc[0]!.errors.some(e => e.includes('۱۰') || e.includes('10')));

const subs = Array.from({ length: 10 }, (_, i) =>
  `<subquestion format="html"><text>چپ ${i + 1}</text><answer fraction="100" format="html"><text>راست ${i + 1}</text></answer></subquestion>`).join('');
const matchXml = Buffer.from(
  `<quiz><question type="matching"><questiontext format="html"><text>جورکردن ده‌تایی</text></questiontext>${subs}</question></quiz>`,
  'utf8',
);
const moodleMatch = parseMoodleXml(matchXml).rows;
ok('جورکردن ۱۰ جفتی مودل رد می‌شود', moodleMatch.length === 1 && !moodleMatch[0]!.ok && moodleMatch[0]!.question === null);

console.log('\n۶) P1 — مجموع بارم، توضیح، نمره منفی و روش نمره‌دهی');
{
  const tStart = new Date('2026-01-01T05:30:00Z');
  const tEnd = new Date('2026-01-01T07:30:00Z');
  const perStudentPool = { rule: { tagFilter: 'ریاضی', drawCount: 5, scoreEach: 2 }, eligibleCount: 10 };
  ok('آزمون صرفاً استخری «هر دانشجو جداگانه» قابل انتشار است',
    publishReadiness({ questionsCount: 0, totalScore: 0, pools: [perStudentPool], targetTotalScore: 10, startAt: tStart, endAt: tEnd, durationMinutes: 90 }).length === 0);
  ok('ناهماهنگی نمرهٔ کل با مجموع (سؤال‌های ثابت + استخر) خطا می‌دهد',
    publishReadiness({ questionsCount: 0, totalScore: 0, pools: [perStudentPool], targetTotalScore: 12, startAt: tStart, endAt: tEnd, durationMinutes: 90 })
      .some(e => e.includes('برابر نیست') && e.includes('(10)')));
}
{
  const base: ExamSettingsInput = {
    title: 'پایان‌ترم پایگاه داده', examType: 'FINAL', deliveryMode: 'SCHEDULED',
    structureMode: 'LINEAR', gradingMode: 'AUTO', questionBehaviour: 'DEFERRED', gradingMethod: 'HIGHEST',
    startAtText: '1405/10/20 09:00', endAtText: '1405/10/20 11:00', durationMinutes: 90, graceSeconds: 60,
    attemptsAllowed: 1, passScore: 10, shuffleQuestions: true, shuffleOptions: true, questionsPerPage: 1,
    allowBackwardNav: true, allowReviewBeforeSubmit: true, lockdownLevel: 'BASIC', webcamRequired: false,
    resultPolicy: 'AFTER_PUBLISH', reviewPolicy: 'AFTER_CLOSE', gradeComponent: 'FINAL',
    requireEduApproval: false, reviewMatrix: {}, levelCuts: [],
  };
  ok('نوع آزمون نامعتبر رد می‌شود', validateExamSettings({ ...base, examType: 'NOT_A_TYPE' as ExamSettingsInput['examType'] }).errors.some(e => e.includes('نوع آزمون نامعتبر')));
  ok('سطح نظارت نامعتبر رد می‌شود', validateExamSettings({ ...base, lockdownLevel: 'HARD' as ExamSettingsInput['lockdownLevel'] }).errors.some(e => e.includes('سطح نظارت نامعتبر')));
  ok('روش نمره‌دهی نامعتبر رد می‌شود', validateExamSettings({ ...base, gradingMethod: 'MEAN' as ExamSettingsInput['gradingMethod'] }).errors.some(e => e.includes('روش نمره‌دهی نامعتبر')));
  ok('نمرهٔ قبولی غیرعددی (NaN از ارقام ناقص) رد می‌شود',
    validateExamSettings({ ...base, passScore: Number('۲۰x'.replace(/[^\d]/g, '') + 'x') }).errors.some(e => e.includes('نمرهٔ قبولی')));
}
{
  const descSnapshot = { type: 'DESCRIPTION' as const, stem: 'توضیح صفحهٔ اول', options: [], answerKey: null };
  const mcqSnapshot = {
    type: 'MCQ_SINGLE' as const, stem: 'پایتخت ایران؟',
    options: [{ label: 'A', body: 'تهران', isCorrect: true }, { label: 'B', body: 'اصفهان', isCorrect: false }],
    answerKey: { kind: 'CHOICE' as const, correctLabels: ['A'] },
  };
  const g = gradeAttempt([
    { questionId: 1, snapshot: descSnapshot, maxScore: 5 },
    { questionId: 2, snapshot: mcqSnapshot, maxScore: 15 },
  ], new Map([[2, { kind: 'CHOICE' as const, selected: ['A'] }]]));
  ok('سؤال توضیح در مخرج نمره حساب نمی‌شود و نیاز به تصحیح ندارد', g.max === 15 && !g.needsManual && g.score === 15);
  const gEmpty = gradeAttempt([{ questionId: 1, snapshot: descSnapshot, maxScore: 5 }], new Map());
  ok('آزمون فقط توضیحی: مخرج صفر، بدون نیاز به تصحیح دستی', gEmpty.max === 0 && !gEmpty.needsManual);
}
{
  const item = { id: 1, type: 'MCQ_SINGLE', stem: 'سؤال', stemFormat: null, answerKeyJson: { kind: 'CHOICE', correctLabels: ['A'] }, explanation: null, partialCreditMode: null, negativeScore: '0.5' };
  const snapshot = buildQuestionSnapshot(item, [
    { label: 'A', body: 'درست', isCorrect: 1, matchKey: null },
    { label: 'B', body: 'غلط', isCorrect: 0, matchKey: null },
  ]);
  ok('نمرهٔ منفی بانک داخل snapshot قفل می‌شود', snapshot.negativeScore === 0.5);
  const wrong = gradeQuestion({ snapshot, answer: { kind: 'CHOICE', selected: ['B'] }, maxScore: 2 });
  ok('پاسخ غلط با نمرهٔ منفی جریمه می‌شود', wrong.score === -0.5);
  const right = gradeQuestion({ snapshot, answer: { kind: 'CHOICE', selected: ['A'] }, maxScore: 2 });
  ok('پاسخ درست همان بارم را می‌گیرد', right.score === 2);
}
ok('روش نمره‌دهی چندتلاش: بالاترین/اولین/آخرین', pickAttemptScore('HIGHEST', [10, 18, 14]) === 18 && pickAttemptScore('FIRST', [10, 18]) === 10 && pickAttemptScore('LAST', [10, 18]) === 18);

console.log('\n۷) P2 — پارس سخت کلید و تبدیل تاریخ فرم');
{
  const strictAb = parseAnswerKeyStrict('الف و ب');
  ok('پارس سخت «الف و ب» → A,B', strictAb.ok && strictAb.key === 'A,B');
  const strictBad = parseAnswerKeyStrict('الف,XYZ,ب');
  ok('توکن نامعتبر پیام صریح می‌دهد (نه حذف بی‌صدا)', !strictBad.ok && strictBad.error.includes('XYZ') && strictBad.error.includes('الف تا ح'));
  ok('کلید خالی خطا می‌دهد', !parseAnswerKeyStrict('   ').ok);
  ok('براکت/ط تهی («الف)»، «جـ») شناسه می‌شوند', parseAnswerKeyStrict('الف)').ok && parseAnswerKeyStrict('جـ').ok);
}
{
  const iso = jalaliFieldToIso('1405/10/20', '09:30');
  const back = isoToJalaliField(iso);
  ok('رفت‌وبرگشت تاریخ/ساعت فرم', back.date === '1405/10/20' && back.time === '09:30');
  ok('ارقام فارسی در فیلد تاریخ', jalaliFieldToIso('۱۴۰۵/۱۰/۲۰', '۰۹:۳۰') === iso);
  const midnight = addMinutesToJalaliField('1405/10/20', '23:45', 30);
  ok('عبور از نیمه‌شب در پایان خودکار', midnight?.date === '1405/10/21' && midnight.time === '00:15');
  ok('مدت نامعتبر → null', addMinutesToJalaliField('1405/10/20', '09:00', Number('۶۰x'.replace(/[^۰-۹x]/g, '') + 'x')) === null);
}

console.log(`\nنتیجه: ${pass} گذشت، ${fail} شکست`);
if (fail) process.exit(1);
