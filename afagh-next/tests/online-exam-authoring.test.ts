/**
 * نگهبان موتور طرح سؤال — including the exact Tab-pasted line from the UI report:
 *     npx tsx tests/online-exam-authoring.test.ts
 */
import { emptyDraft, normalizeDelimiterLine, parseBulkLine, validateDraft, buildDraftsXlsx } from '../src/lib/online-exam-authoring.ts';
import { parseQuestionImport } from '../src/lib/online-exam-import.ts';

let pass = 0;
let fail = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.error(`  ✗ ${name}\n      got:  ${JSON.stringify(got)}\n      want: ${JSON.stringify(want)}`); }
};

const LINE = 'پایتخت ایران کدام است؟\tتهران\tاصفهان\tشیراز\tتبریز\tA';

console.log('\n۱) خط چسبانده‌شده با Tab واقعی (گزارش تصویر کاربر)');
{
  const d = parseBulkLine(LINE, 'MCQ_SINGLE', '\t', emptyDraft());
  eq('صورت سؤال', d.stem, 'پایتخت ایران کدام است؟');
  eq('گزینه‌ها', d.options, ['تهران', 'اصفهان', 'شیراز', 'تبریز']);
  eq('کلید', d.correct, 'A');
  eq('بدون خطای اعتبارسنجی', validateDraft(d), []);
}

console.log('\n۲) Tab کپی‌شده به ⇥ یا چند فاصله');
for (const [name, sep] of [['نشان ⇥', '\u21E5'], ['دو فاصله', '  ']] as const) {
  const line = LINE.replace(/\t/g, sep);
  const d = parseBulkLine(line, 'MCQ_SINGLE', '\t', emptyDraft());
  eq(`${name} → ۴ گزینه و کلید A`, [d.options, d.correct, validateDraft(d)], [
    ['تهران', 'اصفهان', 'شیراز', 'تبریز'], 'A', [],
  ]);
}

console.log('\n۳) جداکنندهٔ ویرگول و انواع دیگر');
{
  const d = parseBulkLine('واحد نیرو؟,نیوتن|Newton', 'SHORT_ANSWER', ',', emptyDraft());
  eq('پاسخ کوتاه', [d.stem, d.answer, validateDraft(d)], ['واحد نیرو؟', 'نیوتن|Newton', []]);
  const e = parseBulkLine('تشریحی بدهید', 'ESSAY', '\t', emptyDraft());
  eq('تشریحی', [e.stem, validateDraft(e)], ['تشریحی بدهید', []]);
}

console.log('\n۴) رفت‌وبرگشت کامل به پارس سرور');
{
  const d = parseBulkLine(LINE, 'MCQ_SINGLE', '\t', emptyDraft());
  const buf = Buffer.from(buildDraftsXlsx([d]));
  const res = parseQuestionImport('authored.xlsx', buf);
  eq('بدون خطای سرستون', res.headerErrors, []);
  eq('۱ سطر سالم', res.rows.filter(r => r.ok).length, 1);
  eq('نوع MCQ_SINGLE', res.rows[0]?.question?.type, 'MCQ_SINGLE');
  eq('کلید A', res.rows[0]?.question?.answerKey, { kind: 'CHOICE', correctLabels: ['A'] });
  eq('۴ گزینه', res.rows[0]?.question?.options.map(o => o.body), ['تهران', 'اصفهان', 'شیراز', 'تبریز']);
}

console.log('\n۵) انواع جداکننده و تشخیص خودکار');
{
  const cols = ['پایتخت ایران کدام است؟', 'تهران', 'اصفهان', 'شیراز', 'تبریز', 'A'];
  for (const [name, sep] of [
    ['Tab', '\t'], ['ویرگول', ','], ['سمی‌کولن', ';'], ['لوله', '|'],
    ['دو دونقطه', '::'], ['چند فاصله', '  '], ['خودکار', 'auto'],
  ] as const) {
    const line = cols.join(sep === 'auto' ? '\t' : sep);
    const d = parseBulkLine(line, 'MCQ_SINGLE', sep, emptyDraft());
    eq(`${name} → ۴ گزینه و کلید A`, [d.options, d.correct, validateDraft(d)], [
      ['تهران', 'اصفهان', 'شیراز', 'تبریز'], 'A', [],
    ]);
  }
  const match = parseBulkLine('پایتخت‌ها\tairan=تهران;فرانسه=پاریس', 'MATCHING', 'auto', emptyDraft());
  eq('تشخیص خودکار جورکردن: «;» داخل جفت‌ها خورده نشود', [match.stem, match.pairs, validateDraft(match)], [
    'پایتخت‌ها', 'airan=تهران;فرانسه=پاریس', [],
  ]);
  const short = parseBulkLine('واحد نیرو؟\tنیوتن|Newton', 'SHORT_ANSWER', 'auto', emptyDraft());
  eq('تشخیص خودکار پاسخ کوتاه: «|» داخل پاسخ خورده نشود', [short.answer, validateDraft(short)], [
    'نیوتن|Newton', [],
  ]);
}

console.log(`\nنتیجه: ${pass} گذشت، ${fail} شکست`);
if (fail) process.exit(1);
