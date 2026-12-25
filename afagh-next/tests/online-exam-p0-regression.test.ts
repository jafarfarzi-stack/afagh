/**
 * نگهبان رگرسیون اصلاحات فوری P0 (بازبینی عمیق آزمون آنلاین):
 *     npx tsx tests/online-exam-p0-regression.test.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { plannedStartText } from '../src/lib/online-exam-builder.ts';
import { isExamEditableStatus } from '../src/lib/online-exam-status.ts';
import { parseQuestionImport, OPTION_LETTERS } from '../src/lib/online-exam-import.ts';
import { parseMoodleXml } from '../src/lib/moodle-xml-import.ts';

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

console.log(`\nنتیجه: ${pass} گذشت، ${fail} شکست`);
if (fail) process.exit(1);
