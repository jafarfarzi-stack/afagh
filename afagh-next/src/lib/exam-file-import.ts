/**
 * ورودی «کل آزمون در یک فایل»: تبدیل متنِ استخراج‌شده از PDFِ یک آزمونِ کامل
 * به سؤال‌های قابل ویرایش.
 *
 * اصل مهم: هیچ‌چیز خودسرانه ذخیره نمی‌شود. خروجی فقط در «فهرست سؤال‌ها»ی موتور
 * طرح سؤال می‌نشیند و استاد پیش از «پیش‌نمایش سرور / ثبت مستقیم» بازبینی و
 * ویرایش می‌کند. پس خوش‌بینانه حدس می‌زنیم و هر حدسِ نامطمئن را هشدار می‌دهیم.
 */
import { CANONICAL_OPTION_LETTERS, canonicalOptionIndex, formatAnswerKeyFa } from '@/lib/option-labels';
import type { Draft } from '@/lib/online-exam-authoring';
import type { QuestionType } from '@/lib/online-exam-types';

export type ParsedExamFile = { drafts: Draft[]; warnings: string[] };

const faToEn = (s: string) => s.replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));

/**
 * شروع سؤالِ شماره‌دار — سه الگوی رایج در PDFهای واقعی:
 * «۳. متن…»، «سوال ۴) متن…»، «12- متن…» با جداکننده؛
 * «1ﻣی توان…» عددِ چسبیده به متنِ فارسی (بدون جداکننده)؛
 * و «۴» تنها در خط (شمارهٔ خطِ جدا که متنِ سؤال در خط بعد می‌آید).
 * عددِ بیش از ۳ رقم (مثل کد ترم ۱۴۰۰۲) هرگز شروع سؤال نمی‌شود.
 */
const Q_START = /^(?:سوال\s*|سؤال\s*)?([0-9]{1,3}|[۰-۹]{1,3})(?:\s*[.．،,:：\-–)]\s*(.*)|(?=[^0-9۰-۹\s])(.*)|(?=\s*$))/;
/** گزینه: «الف. متن»، «ب) متن»، «C) متن» — فقط تک‌حرف + جداکننده */
const OPT = /^([اآبپتثجچحخدذرزژسشصضطظعغفقکگلمنوهیA-Ha-h])\s*[.．،,:：\-–)]\s*(.+)$/;
/**
 * برچسب گزینه در PDFهای واقعی — برچسب‌های کلاسیک «الف/ب/ج/د» بدون جداکننده هم
 * (مثل «الفکلیک-انتخاب» یا «بگزینه Review») پذیرفته می‌شوند؛ برچسب‌های دیگر
 * فقط با جداکنندهٔ واقعی معتبرند تا متنِ سؤال به‌اشتباه گزینه نشود.
 */
const OPT_PIECE = /^(الف|[بجده])(?:\s*[.．،,:：\-–)]\s*)?(.{2,})$/;
/** کلید: «پاسخ: ب»، «کلید صحیح: ۲»، «جواب — الف» */
const KEY = /^(?:پاسخ|جواب|کلید)\s*(?:صحیح|درست|نادرست|انتخابی)?\s*[:：\-–]?\s*(.*)$/;

const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

/** تبدیل کلیدِ خام (حرف/عدد/متن گزینه) به کلید کاننیک «A,B» */
function resolveCorrectKey(rawKey: string, options: string[]): string {
  const raw = (rawKey ?? '').trim();
  if (!raw) return '';
  const toks = raw.split(/[,،;؛|/\s]+/).map(t => t.trim()).filter(Boolean);

  // ۱) حرف گزینه («ب»، «الف»، «B»، «جـ»)
  const byLetter = toks.map(t => canonicalOptionIndex(t)).filter(i => i >= 0 && i < options.length);
  if (byLetter.length) return formatAnswerKeyFa(byLetter.map(i => CANONICAL_OPTION_LETTERS[i]).join(','));

  // ۲) شمارهٔ گزینه («۲» یا «3»)
  const byNumber = toks
    .map(t => Number(faToEn(t)))
    .filter(n => Number.isInteger(n) && n >= 1 && n <= options.length);
  if (byNumber.length) return formatAnswerKeyFa(byNumber.map(n => CANONICAL_OPTION_LETTERS[n - 1]).join(','));

  // ۳) خودِ متن گزینه
  const hit = options.findIndex(o => o.length >= 2 && (raw.includes(o) || o.includes(raw)));
  if (hit >= 0) return formatAnswerKeyFa(CANONICAL_OPTION_LETTERS[hit]);
  return '';
}

function draftFromParsed(stem: string, options: string[], rawKey: string, base: Draft): Draft {
  const useOptions = options.length >= 2;
  const correct = useOptions ? resolveCorrectKey(rawKey, options) : '';
  const multi = useOptions && correct.includes(',');
  const type: QuestionType = useOptions
    ? (multi ? 'MCQ_MULTI' : 'MCQ_SINGLE')
    : (base.type === 'MCQ_SINGLE' || base.type === 'MCQ_MULTI' ? 'ESSAY' : base.type);

  return {
    ...base,
    id: uid(),
    type,
    stem,
    options: useOptions ? options : ['', '', '', ''],
    correct,
    answer: useOptions ? '' : (rawKey || ''),
    tolerance: '',
    pairs: '',
    order: '',
    media: '',
  };
}

/**
 * متنِ خام PDF (یک سؤال در هر بلوکِ شماره‌دار) → سؤال‌های موقت.
 * هشدارها به کاربر نشان داده می‌شوند تا بداند کجا باید دستی اصلاح کند.
 */
export function parseExamTextToDrafts(text: string, base: Draft): ParsedExamFile {
  const lines = text.split(/\r?\n/).map(l => l.replace(/\u00a0/g, ' ').trim()).filter(Boolean);
  const drafts: Draft[] = [];
  const warnings: string[] = [];

  let cur: { stem: string[]; options: string[]; key: string } | null = null;
  const flush = () => {
    if (!cur) return;
    const stem = cur.stem.join(' ').replace(/\s+/g, ' ').trim();
    if (stem.replace(/\D/g, '').length >= 2 || stem.length >= 12) {
      drafts.push(draftFromParsed(stem, cur.options, cur.key, base));
    } else if (cur.options.length || cur.key) {
      warnings.push(`بندِ بدون صورت سؤال کنار گذاشته شد: «${stem.slice(0, 30)}»`);
    }
    cur = null;
  };

  for (const line of lines) {
    const q = line.match(Q_START);
    if (q) {
      flush();
      cur = { stem: [(q[2] ?? q[3] ?? '').trim()], options: [], key: '' };
      continue;
    }
    if (!cur) continue; // سرصفحه/پاورقی/توضیح آزمون قبل از اولین سؤال
    const k = line.match(KEY);
    if (k && (k[1] ?? '').trim()) { cur.key = k[1]!.trim(); continue; }
    // گزینه‌های پرانتزدار: «(الف…(ب…(ج…(د…» در یک خط، یا یک گزینه در خط با پرانتز آغازین
    // جداکردن گزینه‌ها در یک خط: پرانتز + برچسب گزینه (الف/ب/… یا A/B/…)
    if (line.startsWith('(')) {
      const parens = (line.match(/\(/g) ?? []).length;
      const piece = (raw: string) => raw.match(OPT_PIECE)?.[2]?.trim() || raw.match(OPT)?.[2]?.trim() || '';
      const pushOpt = (raw: string) => {
        let t = raw.trim();
        const marked = /^(?:\*|\u2713|\u2714|\u2705)\s*/.test(t) || /\s*(?:\*|\u2713|\u2714|\u2705)$/.test(t);
        t = t.replace(/^(?:\*|\u2713|\u2714|\u2705)\s*/, '').replace(/\s*(?:\*|\u2713|\u2714|\u2705)$/, '').trim();
        const idx = cur!.options.length;
        cur!.options.push(t);
        if (marked && !cur!.key) cur!.key = String(idx + 1); // گزینهٔ علامت‌خورده = کلید
      };
      if (parens >= 2) {
        const parts = line.split('(').map(s => s.trim()).filter(Boolean);
        const texts = parts.map(piece);
        if (parts.length >= 2 && texts.every(Boolean)) {
          for (const t of texts.slice(0, 8 - cur.options.length)) pushOpt(t);
          continue;
        }
      } else if (cur.options.length < 8) {
        const one = piece(line.replace(/^\(\s*/, ''));
        if (one) { pushOpt(one); continue; }
      }
    }
    const o = line.match(OPT);
    if (o && cur.options.length < 8) {
      let t = o[2]!.trim();
      const marked = /^(?:\*|\u2713|\u2714|\u2705)\s*/.test(t) || /\s*(?:\*|\u2713|\u2714|\u2705)$/.test(t);
      t = t.replace(/^(?:\*|\u2713|\u2714|\u2705)\s*/, '').replace(/\s*(?:\*|\u2713|\u2714|\u2705)$/, '').trim();
      const idx = cur.options.length;
      cur.options.push(t);
      if (marked && !cur.key) cur.key = String(idx + 1);
      continue;
    }
    // ادامهٔ شکستهٔ آخرین گزینه (خط بعدیِ بدون برچسب) به همان گزینه می‌چسبد
    const op = line.match(OPT_PIECE);
    if (op && cur.options.length < 8) {
      let t = op[2]!.trim();
      const marked = /^(?:\*|\u2713|\u2714|\u2705)\s*/.test(t) || /\s*(?:\*|\u2713|\u2714|\u2705)$/.test(t);
      t = t.replace(/^(?:\*|\u2713|\u2714|\u2705)\s*/, '').replace(/\s*(?:\*|\u2713|\u2714|\u2705)$/, '').trim();
      const idx = cur.options.length;
      cur.options.push(t);
      if (marked && !cur.key) cur.key = String(idx + 1);
      continue;
    }
    // نویزهای رایج اسلاید/صفحه (مثل Delete Slide) و خط‌های صرفاً نمادین نادیده گرفته می‌شوند
    // خطِ خالی پس از سؤال، سؤال قبلی را می‌بندد
    if (cur.options.length) {
      const last = cur.options.length - 1;
      cur.options[last] = `${cur.options[last]} ${line}`.replace(/\s+/g, ' ').trim();
      continue;
    }
    cur.stem.push(line);
  }
  flush();

  if (!drafts.length) {
    warnings.push('هیچ سؤالِ شماره‌داری در متن پیدا نشد؛ اگر PDF اسکن‌شده است صفحه‌ها را به‌صورت تصویر بدهید.');
    return { drafts, warnings };
  }

  const noKey = drafts.filter(d => (d.type === 'MCQ_SINGLE' || d.type === 'MCQ_MULTI') && !d.correct).length;
  const asEssay = drafts.filter(d => d.type === 'ESSAY').length;
  if (noKey) warnings.push(`${noKey} سؤال کلید پاسخ ندارد؛ با «ویرایش» کلید را بگذارید.`);
  if (asEssay) warnings.push(`${asEssay} سؤال گزینه پیدا نکرد و موقتاً «تشریحی» شد؛ نوع و پاسخ را اصلاح کنید.`);
  return { drafts, warnings };
}
