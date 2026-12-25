/**
 * نگهبان قالب چندشیتی بانک سؤال و پارس چندشیتی:
 *     npx tsx tests/arch-question-bank-template.test.ts
 */
import { buildQuestionBankTemplate, QUESTION_BANK_TEMPLATE_SHEETS } from '../src/lib/online-exam-template.ts';
import { parseQuestionImport } from '../src/lib/online-exam-import.ts';
import { readXlsx, writeXlsx } from '../src/lib/migration/xlsx.ts';
import { buildBrowserXlsx } from '../src/lib/browser-xlsx.ts';

let pass = 0;
let fail = 0;
const ok = (name: string, cond: boolean, detail = '') => {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.error(`  ✗ ${name}${detail ? `\n      ${detail}` : ''}`); }
};
const eq = (name: string, got: unknown, want: unknown) =>
  ok(name, JSON.stringify(got) === JSON.stringify(want), `got: ${JSON.stringify(got)} · want: ${JSON.stringify(want)}`);

const buf = buildQuestionBankTemplate();
const sheets = readXlsx(buf);
const parsed = parseQuestionImport('template.xlsx', buf);

console.log('\n۱) ساختار قالب — یک شیت برای هر نوع سؤال');
eq('تعداد شیت‌ها', sheets.length, 9);
eq('نام شیت‌ها یکتاست', new Set(sheets.map(s => s.name)).size, sheets.length);
ok('نام هر شیت ≤ ۳۱ نویسه (محدودیت اکسل)', sheets.every(s => s.name.length <= 31));
ok('همهٔ شیت‌ها سرستون «نوع سؤال» و «صورت سؤال» دارند',
  sheets.every(s => s.rows[0]?.includes('نوع سؤال') && s.rows[0]?.includes('صورت سؤال')));
ok('شیت «تشریحی» وجود دارد', sheets.some(s => s.name === 'تشریحی'));
eq('تعداد تعریف‌ها با شیت‌ها برابر است', QUESTION_BANK_TEMPLATE_SHEETS.length, sheets.length);

console.log('\n۲) پارس همهٔ شیت‌های قالب نمونه');
eq('بدون خطای سرستون', parsed.headerErrors, []);
eq('تعداد کل سطرها', parsed.total, 9);
eq('همهٔ سطرها سالم', parsed.rows.filter(r => r.ok).length, 9);
eq('نام شیت در هر سطر ثبت شده', parsed.rows.every(r => Boolean(r.sheet)), true);
eq('انواع پارس‌شده', parsed.rows.map(r => r.question?.type), [
  'MCQ_SINGLE', 'MCQ_MULTI', 'TRUE_FALSE', 'SHORT_ANSWER', 'NUMERICAL',
  'MATCHING', 'ORDERING', 'ESSAY', 'DESCRIPTION',
]);
eq('سؤال تشریحی → تصحیح دستی (MANUAL)', parsed.rows.find(r => r.sheet === 'تشریحی')?.question?.answerKey, { kind: 'MANUAL' });

console.log('\n۳) انتخاب تک‌شیت یا نخستین شیت');
eq('فهرست شیت‌ها در نتیجه', parsed.sheetNames, sheets.map(s => s.name));
{
  const onlyEssay = parseQuestionImport('template.xlsx', buf, { sheet: 'تشریحی' });
  eq('فقط شیت تشریحی → ۱ سطر', onlyEssay.total, 1);
  eq('نوع تشریحی', onlyEssay.rows[0]?.question?.type, 'ESSAY');
  eq('نام شیت انتخابی', onlyEssay.sheet, 'تشریحی');
  const first = parseQuestionImport('template.xlsx', buf, { firstOnly: true });
  eq('فقط شیت نخست → ۱ سطر', first.total, 1);
  eq('نوع شیت نخست', first.rows[0]?.question?.type, 'MCQ_SINGLE');
  const missing = parseQuestionImport('template.xlsx', buf, { sheet: 'وجودندارد' });
  ok('شیت ناموجود خطا می‌دهد', missing.headerErrors.some(e => e.includes('پیدا نشد')));
}

console.log('\n۴) سقف ۵۰۰ سطر روی مجموع شیت‌ها');
const big = writeXlsx([0, 1].map(i => ({
  name: `شیت${i + 1}`,
  rows: [
    ['نوع سؤال', 'صورت سؤال', 'بارم'],
    ...Array.from({ length: 300 }, (_, r) => ['تشریحی', `سؤال ${i}-${r}`, '1']),
  ],
})));
const bigParsed = parseQuestionImport('big.xlsx', big);
eq('مجموع ۶۰۰ سطر → ۵۰۰ سطر پارس می‌شود', bigParsed.total, 500);
ok('خطای سقف ۵۰۰ سطر ثبت می‌شود', bigParsed.headerErrors.some(e => e.includes('500')));

console.log('\n۵) نویسندهٔ XLSX مرورگر (موتور طرح سؤال) ←→ پارس سرور');
{
  const browserBuf = Buffer.from(buildBrowserXlsx([
    {
      name: 'چندگزینه تک',
      rows: [
        ['نوع سؤال', 'صورت سؤال', 'گزینه 1', 'گزینه 2', 'پاسخ صحیح', 'بارم'],
        ['چندگزینه', 'پایتخت ایران؟', 'تهران', 'اصفهان', 'A', 2],
      ],
    },
    {
      name: 'تشریحی',
      rows: [['نوع سؤال', 'صورت سؤال', 'بارم'], ['تشریحی', 'توضیح دهید', 5]],
    },
  ]));
  eq('شیت‌های خروجی مرورگر', readXlsx(browserBuf).map(s => s.name), ['چندگزینه تک', 'تشریحی']);
  const br = parseQuestionImport('authored.xlsx', browserBuf);
  eq('بدون خطای سرستون', br.headerErrors, []);
  eq('همهٔ سطرها سالم', br.rows.filter(r => r.ok).length, 2);
  eq('انواع', br.rows.map(r => r.question?.type), ['MCQ_SINGLE', 'ESSAY']);
}

console.log(`\nنتیجه: ${pass} گذشت، ${fail} شکست`);
if (fail) process.exit(1);
