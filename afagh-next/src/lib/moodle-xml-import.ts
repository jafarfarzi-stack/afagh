/**
 * واردسازی خودکار فایل XML مودل (خروجی ابزار «سازندهٔ سوالات مودل» یا صادرات
 * خود Moodle) به همان ساختار `ImportedQuestion` که بانک سؤال آفاق استفاده می‌کند.
 *
 * هیچ تبدیل دستیِ Excel لازم نیست: کافی است فایل .xml در «واردسازی انبوه»
 * بارگذاری شود تا پیش‌نمایش و ثبت، دقیقاً مثل اکسل چندشیتی انجام شود.
 */
import { XMLParser } from 'fast-xml-parser';
import { OPTION_LETTERS, type ImportedQuestion, type ImportRowResult } from '@/lib/online-exam-import';
import type { AnswerKey, QuestionType } from '@/lib/online-exam-types';

type XmlNode = string | number | Record<string, unknown>;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true,
  isArray: (name) => ['question', 'answer', 'subquestion', 'unit', 'dataset_definition'].includes(name),
  trimValues: true,
  parseTagValue: false,
  // 🔒 S16: ورودی XML از استاد نامعتبر تلقی می‌شود؛ گسترش موجودیتها را خاموش
  // می‌کنیم تا Billion Laughs / Entity Expansion حتی در حد محافظتهای داخلی
  // fast-xml-parser رخ ندهد (Classic XXE همواره در این کتابخانه پشتیبانی نشده است).
  processEntities: false,
});

const asArray = (v: unknown): Record<string, unknown>[] => {
  if (v == null) return [];
  if (Array.isArray(v)) return v.filter((x): x is Record<string, unknown> => x && typeof x === 'object');
  return typeof v === 'object' ? [v as Record<string, unknown>] : [];
};

const textOf = (v: unknown): string => {
  if (v == null) return '';
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return textOf(o['#text'] ?? o.text ?? o['#cdata'] ?? '');
  }
  return '';
};

/** پاک‌سازی HTML سبک مودل (p/br/span) و نرمال‌سازی فاصله‌ها. */
const cleanText = (v: unknown): string => textOf(v)
  .replace(/<br\s*\/?>/gi, '\n')
  .replace(/<\/(p|div|li)>/gi, '\n')
  .replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/gi, ' ')
  .replace(/[ \t]+/g, ' ')
  .replace(/\n{3,}/g, '\n\n')
  .trim();

const numOf = (v: unknown, fallback = 0): number => {
  const n = Number(String(textOf(v) || '').replace(/,/g, '.'));
  return Number.isFinite(n) ? n : fallback;
};

const fractionOf = (a: Record<string, unknown>): number => numOf(a['@_fraction'], 0);

/** تشخیص XML مودل پیش از تلاش برای خواندن به‌عنوان xlsx/CSV. */
export function isMoodleXml(fileName: string, buf: Buffer): boolean {
  if (!/\.xml$/i.test(fileName)) return false;
  const head = buf.subarray(0, 8192).toString('utf8').replace(/^\uFEFF/, '').trim();
  return /^(?:<\?xml[\s\S]{0,256}?)?<quiz[\s>]/i.test(head);
}

function makeRow(
  line: number,
  question: ImportedQuestion | null,
  errors: string[],
  previewType: QuestionType | null,
  stem: string,
  options: string[],
): ImportRowResult {
  return { line, sheet: 'Moodle XML', ok: errors.length === 0 && question != null, errors, question, preview: { type: previewType, stem: stem.slice(0, 140), options: options.slice(0, 6) } };
}

export function parseMoodleXml(buf: Buffer): { rows: ImportRowResult[]; headerErrors: string[] } {
  let doc: Record<string, unknown>;
  try {
    doc = parser.parse(buf.toString('utf8')) as Record<string, unknown>;
  } catch {
    return { rows: [], headerErrors: ['فایل XML مودل خوانده نشد؛ ساختار نامعتبر است.'] };
  }
  const quiz = doc.quiz as Record<string, unknown> | undefined;
  if (!quiz || typeof quiz !== 'object') {
    return { rows: [], headerErrors: ['ریشهٔ <quiz> در فایل XML مودل پیدا نشد.'] };
  }

  const questions = asArray(quiz.question);
  if (questions.length === 0) {
    return { rows: [], headerErrors: ['هیچ سؤالی در فایل XML مودل پیدا نشد.'] };
  }

  const rows: ImportRowResult[] = [];
  let line = 0;

  for (const q of questions) {
    line++;
    const moodleType = String(q['@_type'] ?? '').trim().toLowerCase();
    if (!moodleType || moodleType === 'category') continue;

    const stem = cleanText(q.questiontext);
    const explanation = cleanText(q.generalfeedback) || null;
    const score = Math.max(0, numOf(q.defaultgrade, 1));
    const answers = asArray(q.answer);
    const errors: string[] = [];
    if (!stem) errors.push('صورت سؤال خالی است.');

    let type: QuestionType | null = null;
    let options: ImportedQuestion['options'] = [];
    let answerKey: AnswerKey | null = null;

    if (moodleType === 'multichoice') {
      type = String(q.single ?? 'true').toLowerCase() === 'false' ? 'MCQ_MULTI' : 'MCQ_SINGLE';
      const bodies = answers.map(a => cleanText(a.text));
      const correctIdx = answers.map((a, i) => fractionOf(a) > 0 ? i : -1).filter(i => i >= 0);
      if (bodies.length < 2) errors.push('حداقل دو گزینه لازم است.');
      if (bodies.length > OPTION_LETTERS.length) errors.push(`تعداد گزینه‌ها (${bodies.length}) بیش از حداکثر ${OPTION_LETTERS.length} گزینه مجاز است.`);
      if (correctIdx.length === 0) errors.push('هیچ گزینهٔ درستی (fraction > 0) یافت نشد.');
      if (type === 'MCQ_SINGLE' && correctIdx.length > 1) errors.push('سؤال تک‌پاسخ فقط یک کلید دارد.');
      const labels = correctIdx.map(i => OPTION_LETTERS[i] as string);
      options = bodies.map((body, i) => ({
        label: OPTION_LETTERS[i] as string,
        body,
        isCorrect: labels.includes(OPTION_LETTERS[i] as string),
        matchKey: null,
      }));
      answerKey = { kind: 'CHOICE', correctLabels: labels };
    } else if (moodleType === 'truefalse') {
      type = 'TRUE_FALSE';
      const correct = answers.find(a => fractionOf(a) > 0);
      const raw = cleanText(correct?.text).toLowerCase();
      if (raw !== 'true' && raw !== 'false') errors.push('پاسخ درست/غلط نامعتبر است.');
      options = [
        { label: 'TRUE', body: 'درست', isCorrect: raw === 'true', matchKey: null },
        { label: 'FALSE', body: 'غلط', isCorrect: raw === 'false', matchKey: null },
      ];
      answerKey = { kind: 'CHOICE', correctLabels: [raw === 'false' ? 'FALSE' : 'TRUE'] };
    } else if (moodleType === 'shortanswer') {
      type = 'SHORT_ANSWER';
      const accepted = answers.filter(a => fractionOf(a) > 0).map(a => cleanText(a.text)).filter(Boolean);
      // خروجی ابزار مودل گاهی چند پاسخ را با '=' در یک <answer> می‌گذارد
      const flat = accepted.flatMap(x => x.split('=').map(s => s.trim()).filter(Boolean));
      if (!flat.length) errors.push('هیچ پاسخ پذیرفته‌شده‌ای یافت نشد.');
      answerKey = { kind: 'TEXT', accepted: flat };
    } else if (moodleType === 'numerical') {
      type = 'NUMERICAL';
      const correct = answers.find(a => fractionOf(a) > 0);
      const accepted = [numOf(correct?.text, NaN)].filter(Number.isFinite);
      if (!accepted.length) errors.push('پاسخ عددی نامعتبر است.');
      answerKey = { kind: 'NUMERIC', accepted, tolerance: Math.max(0, numOf(correct?.tolerance, 0)) };
    } else if (moodleType === 'matching') {
      type = 'MATCHING';
      const subs = asArray(q.subquestion);
      const lefts: string[] = [];
      const pairs: Record<string, string> = {};
      options = subs.map((s, i) => {
        const left = cleanText(s.text);
        const right = cleanText((asArray(s.answer)[0] ?? {}).text);
        if (left) lefts.push(left);
        const label = OPTION_LETTERS[i] as string;
        if (left && right) pairs[label] = right;
        return { label, body: left, isCorrect: false, matchKey: right || null };
      });
      if (subs.length > OPTION_LETTERS.length) errors.push(`تعداد جفت‌های جورکردن (${subs.length}) بیش از حداکثر ${OPTION_LETTERS.length} مجاز است.`);
      if (Object.keys(pairs).length < 2) errors.push('برای جورکردن حداقل دو جفت لازم است.');
      answerKey = { kind: 'MATCH', pairs };
    } else if (moodleType === 'essay') {
      type = 'ESSAY';
      answerKey = { kind: 'MANUAL' };
    } else if (moodleType === 'description') {
      type = 'DESCRIPTION';
      answerKey = null;
    } else {
      errors.push(`نوع مودل «${moodleType}» در واردسازی انبوه آفاق پشتیبانی نمی‌شود.`);
    }

    const question: ImportedQuestion | null = type && stem && errors.length === 0
      ? {
        type, stem, score, negativeScore: 0, difficulty: null,
        topicTags: null, explanation, courseRef: null, courseGroupRef: null, status: 'DRAFT',
        options, answerKey,
      }
      : null;

    rows.push(makeRow(line + 1, question, errors, type, stem, options.map(o => o.body)));
  }

  return { rows, headerErrors: [] };
}
