'use client';

/**
 * موتور طرح سؤال درون بخشی واردسازی انبوه — الهام‌گرفته از ابزار مستقل مودل،
 * اما بومی آفاق: ساخت تک‌به‌تک یا چسباندن متن انبوه، فهرست زندهٔ قابل ویرایش،
 * و ثبت مستقیم در بانک سؤال از همان مسیر امن واردسازی (بدون تبدیل دستی فایل).
 */
import { useMemo, useState } from 'react';
import { buildBrowserXlsx } from '@/lib/browser-xlsx';
import {
  BASE_HEAD, BASE_WIDTHS, COMMON_HEAD, COMMON_WIDTHS,
  QUESTION_BANK_TEMPLATE_SHEETS, type TemplateSheetSpec,
} from '@/lib/online-exam-template-spec';
import type { QuestionType } from '@/lib/online-exam-types';

const TYPES: { value: QuestionType; label: string; sheet: string; hint: string }[] = [
  { value: 'MCQ_SINGLE', label: 'چندگزینه‌ای تک‌پاسخ', sheet: 'چندگزینه تک', hint: 'صورت سؤال ⇥ گزینه1 ⇥ گزینه2 ⇥ گزینه3 ⇥ گزینه4 ⇥ A' },
  { value: 'MCQ_MULTI', label: 'چندگزینه‌ای چندپاسخ', sheet: 'چندگزینه چند', hint: 'صورت سؤال ⇥ گزینه1 ⇥ گزینه2 ⇥ گزینه3 ⇥ گزینه4 ⇥ A,B' },
  { value: 'TRUE_FALSE', label: 'درست / غلط', sheet: 'درست غلط', hint: 'صورت سؤال ⇥ درست (یا غلط)' },
  { value: 'SHORT_ANSWER', label: 'پاسخ کوتاه', sheet: 'پاسخ کوتاه', hint: 'صورت سؤال ⇥ پاسخ1|پاسخ2' },
  { value: 'NUMERICAL', label: 'عددی', sheet: 'عددی', hint: 'صورت سؤال ⇥ 36 ⇥ تلورانس (اختیاری)' },
  { value: 'MATCHING', label: 'جورکردن', sheet: 'جورکردن', hint: 'صورت سؤال ⇥ ایران=تهران;فرانسه=پاریس' },
  { value: 'ORDERING', label: 'مرتبسازی', sheet: 'مرتبسازی', hint: 'صورت سؤال ⇥ مورد1|مورد2|مورد3' },
  { value: 'ESSAY', label: 'تشریحی (تصحیح دستی)', sheet: 'تشریحی', hint: 'فقط صورت سؤال در هر خط' },
  { value: 'DESCRIPTION', label: 'توضیح / راهنما', sheet: 'توضیح', hint: 'فقط متن راهنما در هر خط' },
];

const SPEC_BY_TYPE = new Map<string, TemplateSheetSpec>(
  QUESTION_BANK_TEMPLATE_SHEETS.map(s => [TYPES.find(t => t.sheet === s.name)?.value ?? '', s]),
);
const TYPE_BY_VALUE = new Map(TYPES.map(t => [t.value, t]));

interface Draft {
  id: string;
  type: QuestionType;
  stem: string;
  options: string[];
  correct: string;
  answer: string;
  tolerance: string;
  pairs: string;
  order: string;
  score: number;
  negativeScore: number;
  difficulty: number | null;
  tags: string;
  explanation: string;
  course: string;
  status: 'DRAFT' | 'APPROVED';
}

const emptyDraft = (type: QuestionType = 'MCQ_SINGLE'): Draft => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  type, stem: '', options: ['', '', '', ''], correct: '',
  answer: '', tolerance: '', pairs: '', order: '',
  score: 1, negativeScore: 0, difficulty: null,
  tags: '', explanation: '', course: '', status: 'DRAFT',
});

const inputCls = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900';
const labelCls = 'block text-2xs font-bold text-slate-600';

function splitDelimited(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') { field += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && line.startsWith(delimiter, i)) {
      out.push(field.trim()); field = ''; i += delimiter.length - 1;
    } else field += ch;
  }
  out.push(field.trim());
  return out;
}

function validateDraft(d: Draft): string[] {
  const e: string[] = [];
  if (!d.stem.trim()) e.push('صورت سؤال خالی است.');
  if (d.score < 0) e.push('بارم نمی‌تواند منفی باشد.');
  if (d.type === 'MCQ_SINGLE' || d.type === 'MCQ_MULTI') {
    const opts = d.options.filter(x => x.trim());
    if (opts.length < 2) e.push('حداقل دو گزینه لازم است.');
    const keys = d.correct.split(/[,|،]/).map(x => x.trim().toUpperCase()).filter(Boolean);
    if (!keys.length) e.push('پاسخ صحیح را بنویسید (مثلاً A یا A,B).');
    if (d.type === 'MCQ_SINGLE' && keys.length > 1) e.push('تک‌پاسخ فقط یک کلید دارد.');
    if (keys.some(k => !/^[A-F]$/.test(k) || 'ABCDEF'.indexOf(k) >= opts.length)) e.push('کلید به گزینهٔ موجود اشاره نمی‌کند.');
  } else if (d.type === 'TRUE_FALSE') {
    if (!['درست', 'صحیح', 'true', '1', 'غلط', 'نادرست', 'false', '0'].includes(d.correct.trim().toLowerCase())) {
      e.push('پاسخ را «درست» یا «غلط» بگذارید.');
    }
  } else if (d.type === 'SHORT_ANSWER') {
    if (!d.answer.trim()) e.push('ستون پاسخ را پر کنید (چند پاسخ با |).');
  } else if (d.type === 'NUMERICAL') {
    const vals = d.answer.split(/[|,،]/).map(x => Number(x.trim())).filter(Number.isFinite);
    if (!vals.length) e.push('پاسخ عددی معتبر بدهید.');
    if (d.tolerance && !Number.isFinite(Number(d.tolerance))) e.push('تلورانس باید عدد باشد.');
  } else if (d.type === 'MATCHING') {
    const pairs = d.pairs.split(';').filter(p => /=/.test(p));
    if (pairs.length < 2) e.push('حداقل دو جفت به شکل «چپ=راست;چپ۲=راست۲» لازم است.');
  } else if (d.type === 'ORDERING') {
    const items = d.order.split('|').map(x => x.trim()).filter(Boolean);
    if (items.length < 2) e.push('حداقل دو مورد با | جدا کنید.');
  }
  return e;
}

function draftToRow(d: Draft): (string | number)[] {
  const spec = SPEC_BY_TYPE.get(d.type)!;
  const typeLabel = spec.type;
  const specific: (string | number)[] = spec.specific.map(col => {
    if (/^گزینه\s*\d+$/.test(col)) {
      const i = Number(col.replace(/\D/g, '')) - 1;
      return d.options[i] ?? '';
    }
    if (col === 'پاسخ صحیح') return d.correct;
    if (col === 'پاسخ') return d.answer;
    if (col === 'تلورانس') return d.tolerance;
    if (col === 'جفت ها') return d.pairs;
    if (col === 'ترتیب صحیح') return d.order;
    return '';
  });
  return [
    typeLabel, d.stem, ...specific,
    d.score, d.negativeScore, d.difficulty ?? '', d.tags,
    d.explanation, d.course, d.status,
  ];
}

function buildDraftsXlsx(drafts: Draft[]): Uint8Array {
  const bySheet = new Map<string, Draft[]>();
  for (const d of drafts) {
    const s = TYPE_BY_VALUE.get(d.type)?.sheet ?? 'سوالات';
    bySheet.set(s, [...(bySheet.get(s) ?? []), d]);
  }
  return buildBrowserXlsx(QUESTION_BANK_TEMPLATE_SHEETS
    .filter(s => bySheet.has(s.name))
    .map(s => ({
      name: s.name,
      rows: [
        [...BASE_HEAD, ...s.specific, ...COMMON_HEAD],
        ...bySheet.get(s.name)!.map(draftToRow),
      ],
      widths: [...BASE_WIDTHS, ...s.widths, ...COMMON_WIDTHS],
    })));
}

interface PreviewState {
  ok: boolean;
  error?: string;
  total?: number;
  okCount?: number;
  errorCount?: number;
  inserted?: number;
  addedToExam?: number;
  skipped?: number;
  rows?: { line: number; sheet?: string; ok: boolean; errors: string[]; stem: string }[];
}

interface Props {
  courses: { id: number; title: string; code: string }[];
  examId?: number;
  onClose: () => void;
  onImported: () => void;
}

export default function QuestionAuthoringStudio({ courses, examId, onClose, onImported }: Props) {
  const [mode, setMode] = useState<'single' | 'bulk'>('single');
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [form, setForm] = useState<Draft>(emptyDraft());
  const [editing, setEditing] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [bulkText, setBulkText] = useState('');
  const [delimiter, setDelimiter] = useState<'\t' | ','>('\t');
  const [bulkErrors, setBulkErrors] = useState<string[]>([]);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');

  const stats = useMemo(() => {
    const byType = new Map<string, number>();
    for (const d of drafts) byType.set(d.type, (byType.get(d.type) ?? 0) + 1);
    return { total: drafts.length, byType };
  }, [drafts]);

  const setField = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setForm(f => ({ ...f, [key]: value }));

  const changeType = (type: QuestionType) => {
    setForm(f => ({ ...emptyDraft(type), score: f.score, negativeScore: f.negativeScore, difficulty: f.difficulty, tags: f.tags, explanation: f.explanation, course: f.course, status: f.status }));
    setFormErrors([]);
  };

  const addSingle = () => {
    const errors = validateDraft(form);
    if (errors.length) { setFormErrors(errors); return; }
    if (editing) setDrafts(ds => ds.map(d => d.id === editing ? { ...form, id: editing } : d));
    else setDrafts(ds => [...ds, form]);
    setForm(emptyDraft(form.type));
    setEditing(null);
    setFormErrors([]);
    setPreview(null);
    setToast(editing ? 'سؤال به‌روزرسانی شد.' : 'سؤال به فهرست اضافه شد.');
  };

  const addBulk = () => {
    const lines = bulkText.split(/\r?\n/).filter(l => l.trim());
    if (!lines.length) { setBulkErrors(['متنی وارد نشده است.']); return; }
    const added: Draft[] = [];
    const errors: string[] = [];
    lines.forEach((line, i) => {
      const parts = splitDelimited(line, delimiter);
      const d = emptyDraft(form.type);
      const [stem, ...rest] = parts;
      d.stem = stem ?? '';
      switch (d.type) {
        case 'MCQ_SINGLE':
        case 'MCQ_MULTI': {
          const normalized = rest.map(r => r.toUpperCase().replace(/الف/g, 'A').replace(/ب/g, 'B').replace(/ج/g, 'C').replace(/د/g, 'D'));
          // نخستین ستونی که شبیه کلید (A..F یا A,B) باشد، جایگاه کلید است؛
          // بقیهٔ ستون‌های پیش از آن گزینه‌اند (۲ تا ۶ گزینه).
          const keyIdx = normalized.findIndex((v, idx) => idx > 0 && /^[A-F](?:[,|][A-F])*$/.test(v));
          if (keyIdx > 0) {
            d.options = rest.slice(0, keyIdx).slice(0, 4);
            d.correct = normalized[keyIdx]!;
          } else {
            d.options = rest.slice(0, 4);
            d.correct = normalized[4] ?? '';
          }
          break;
        }
        case 'TRUE_FALSE':
          d.correct = rest[0] ?? '';
          break;
        case 'SHORT_ANSWER':
          d.answer = rest[0] ?? '';
          break;
        case 'NUMERICAL':
          d.answer = rest[0] ?? '';
          d.tolerance = rest[1] ?? '';
          break;
        case 'MATCHING':
          d.pairs = rest.join(';');
          break;
        case 'ORDERING':
          d.order = rest.join('|');
          break;
        default:
          break;
      }
      const errs = validateDraft(d);
      if (errs.length) errors.push(`خط ${i + 1}: ${errs.join('؛ ')}`);
      else added.push(d);
    });
    setBulkErrors(errors);
    if (added.length) {
      setDrafts(ds => [...ds, ...added]);
      setBulkText('');
      setPreview(null);
      setToast(`${added.length} سؤال به فهرست اضافه شد.`);
    }
  };

  const submit = async (modeReq: 'preview' | 'commit') => {
    if (!drafts.length) { setToast('ابتدا حداقل یک سؤال بسازید.'); return; }
    setBusy(true);
    try {
      const xlsx = buildDraftsXlsx(drafts);
      const fd = new FormData();
      fd.append('file', new File([xlsx as unknown as BlobPart], 'authored-questions.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }));
      fd.append('mode', modeReq);
      fd.append('allSheets', '1');
      if (examId) fd.append('examId', String(examId));
      // کد درس از ستون «کد درس» داخل اکسل خوانده می‌شود؛ ارسال کد به‌جای id در courseId نادرست است
      fd.append('status', form.status);
      const res = await fetch('/api/admin/question-bank/import', { method: 'POST', body: fd });
      const data = await res.json();
      setPreview(data as PreviewState);
      if (res.ok && data.ok && modeReq === 'commit') {
        onImported();
        onClose();
      }
    } catch (e) {
      setPreview({ ok: false, error: e instanceof Error ? e.message : 'خطا در ارسال.' });
    } finally {
      setBusy(false);
    }
  };

  const downloadDrafts = () => {
    const xlsx = buildDraftsXlsx(drafts);
    const url = URL.createObjectURL(new Blob([xlsx as unknown as BlobPart], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'authored-questions.xlsx';
    a.click();
    URL.revokeObjectURL(url);
  };

  const startEdit = (d: Draft) => {
    setForm({ ...d, options: [...d.options] });
    setEditing(d.id);
    setMode('single');
    setFormErrors([]);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-black/50 p-3" dir="rtl">
      <div className="my-5 w-full max-w-5xl rounded-2xl bg-white p-4 shadow-2xl">
        <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
          <div>
            <h2 className="font-black text-slate-900">موتور طرح سؤال (انبوه و تک‌به‌تک)</h2>
            <p className="text-2xs text-slate-500">ساخت سؤال بدون اکسل · پیش‌نمایش زنده · ثبت مستقیم در بانک سؤال آفاق</p>
          </div>
          <button onClick={onClose} className="text-xl text-slate-400" aria-label="بستن">×</button>
        </div>

        {toast && (
          <div className="mb-2 rounded-lg bg-emerald-50 px-3 py-1.5 text-2xs font-bold text-emerald-800">{toast}</div>
        )}

        {/* حالت ورود + انتخاب نوع */}
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
          <div className="flex rounded-lg border border-slate-300 bg-white p-0.5 text-2xs font-bold">
            <button type="button" onClick={() => setMode('single')}
              className={`rounded-md px-3 py-1 ${mode === 'single' ? 'bg-sky-700 text-white' : 'text-slate-600'}`}>✏️ تک‌به‌تک</button>
            <button type="button" onClick={() => setMode('bulk')}
              className={`rounded-md px-3 py-1 ${mode === 'bulk' ? 'bg-sky-700 text-white' : 'text-slate-600'}`}>📊 متن انبوه</button>
          </div>
          <label className="flex items-center gap-2 text-2xs font-bold text-slate-700">
            نوع سؤال:
            <select value={form.type} onChange={e => changeType(e.target.value as QuestionType)}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs">
              {TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
          {mode === 'bulk' && (
            <label className="flex items-center gap-2 text-2xs font-bold text-slate-600">
              جداکننده:
              <select value={delimiter} onChange={e => setDelimiter(e.target.value as '\t' | ',')}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs">
                <option value="\t">Tab</option>
                <option value=",">ویرگول (,)</option>
              </select>
            </label>
          )}
          <span className="mr-auto text-2xs font-bold text-slate-500">
            در فهرست: <b className="text-sky-700">{stats.total}</b> سؤال
          </span>
        </div>

        {/* فرم تک‌به‌تک */}
        {mode === 'single' && (
          <div className="mt-3 rounded-xl border border-slate-200 p-3">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className={`${labelCls} md:col-span-2`}>
                صورت سؤال
                <textarea rows={2} value={form.stem} onChange={e => setField('stem', e.target.value)}
                  className={inputCls} placeholder="متن سؤال را بنویسید…" />
              </label>
              {(form.type === 'MCQ_SINGLE' || form.type === 'MCQ_MULTI') && (
                <>
                  <div className="md:col-span-2">
                    <span className={labelCls}>گزینه‌ها</span>
                    <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
                      {form.options.map((o, i) => (
                        <label key={i} className="text-2xs font-bold text-slate-500">
                          گزینه {String.fromCharCode(65 + i)}
                          <input value={o} onChange={e => {
                            const next = [...form.options];
                            next[i] = e.target.value;
                            setField('options', next);
                          }} className={inputCls} />
                        </label>
                      ))}
                    </div>
                  </div>
                  <label className={labelCls}>
                    پاسخ صحیح {form.type === 'MCQ_MULTI' ? '(چند کلید با ,)' : '(A تا F)'}
                    <input value={form.correct} onChange={e => setField('correct', e.target.value)}
                      className={inputCls} placeholder={form.type === 'MCQ_MULTI' ? 'A,C' : 'A'} />
                  </label>
                </>
              )}
              {form.type === 'TRUE_FALSE' && (
                <label className={labelCls}>
                  پاسخ صحیح
                  <select value={form.correct} onChange={e => setField('correct', e.target.value)} className={inputCls}>
                    <option value="">انتخاب کنید…</option>
                    <option value="درست">درست</option>
                    <option value="غلط">غلط</option>
                  </select>
                </label>
              )}
              {(form.type === 'SHORT_ANSWER' || form.type === 'NUMERICAL') && (
                <label className={labelCls}>
                  پاسخ پذیرفته‌شده {form.type === 'SHORT_ANSWER' ? '(چند پاسخ با |)' : '(چند عدد با |)'}
                  <input value={form.answer} onChange={e => setField('answer', e.target.value)} className={inputCls} />
                </label>
              )}
              {form.type === 'NUMERICAL' && (
                <label className={labelCls}>
                  تلورانس
                  <input value={form.tolerance} onChange={e => setField('tolerance', e.target.value)} className={inputCls} placeholder="0" />
                </label>
              )}
              {form.type === 'MATCHING' && (
                <label className={`${labelCls} md:col-span-2`}>
                  جفت‌ها (چپ=راست؛ جفت‌ها با ; جدا شوند)
                  <input value={form.pairs} onChange={e => setField('pairs', e.target.value)}
                    className={inputCls} placeholder="ایران=تهران;فرانسه=پاریس" />
                </label>
              )}
              {form.type === 'ORDERING' && (
                <label className={`${labelCls} md:col-span-2`}>
                  ترتیب صحیح (با | جدا کنید)
                  <input value={form.order} onChange={e => setField('order', e.target.value)}
                    className={inputCls} placeholder="ورود|دریافت سؤالات|پاسخ‌دهی" />
                </label>
              )}
              {(form.type === 'ESSAY' || form.type === 'DESCRIPTION') && (
                <p className="rounded-lg bg-sky-50 p-2 text-2xs text-sky-900 md:col-span-2">
                  {form.type === 'ESSAY'
                    ? 'سؤال تشریحی تصحیح دستی دارد؛ نیازی به کلید پاسخ نیست. می‌توانید روبیک تصحیح را در «توضیح» بنویسید.'
                    : 'این نوع صرفاً متن راهنما/توضیح برای دانشجو است و تصحیح خودکار ندارد.'}
                </p>
              )}
              <label className={labelCls}>بارم<input type="number" min="0" value={form.score}
                onChange={e => setField('score', Number(e.target.value))} className={inputCls} /></label>
              <label className={labelCls}>نمره منفی<input type="number" min="0" step="0.5" value={form.negativeScore}
                onChange={e => setField('negativeScore', Number(e.target.value))} className={inputCls} /></label>
              <label className={labelCls}>سختی (۱–۵)
                <select value={form.difficulty ?? ''} onChange={e => setField('difficulty', e.target.value ? Number(e.target.value) : null)} className={inputCls}>
                  <option value="">تعیین نشده</option>{[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <label className={labelCls}>برچسب‌ها<input value={form.tags} onChange={e => setField('tags', e.target.value)}
                className={inputCls} placeholder="جغرافیا, فصل ۱" /></label>
              <label className={labelCls}>توضیح / پاسخ تشریحی<textarea rows={2} value={form.explanation}
                onChange={e => setField('explanation', e.target.value)} className={inputCls} /></label>
              <label className={labelCls}>کد درس (اختیاری)
                <select value={form.course} onChange={e => setField('course', e.target.value)} className={inputCls}>
                  <option value="">از ستون «کد درس» / پیش‌فرض</option>
                  {courses.map(c => <option key={c.id} value={c.code}>{c.title} ({c.code})</option>)}
                </select>
              </label>
            </div>
            {formErrors.length > 0 && (
              <div className="mt-2 rounded-lg border border-rose-300 bg-rose-50 p-2 text-2xs text-rose-800">
                {formErrors.map((e, i) => <div key={i}>• {e}</div>)}
              </div>
            )}
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={addSingle}
                className="rounded-lg bg-emerald-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-800">
                {editing ? 'ذخیرهٔ تغییرات' : '+ افزودن به فهرست'}
              </button>
              {editing && <button type="button" onClick={() => { setEditing(null); setForm(emptyDraft(form.type)); }}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-600">انصراف از ویرایش</button>}
            </div>
          </div>
        )}

        {/* ورود انبوه از متن */}
        {mode === 'bulk' && (
          <div className="mt-3 rounded-xl border border-slate-200 p-3">
            <div className="mb-2 rounded-lg border border-sky-200 bg-sky-50 p-2 text-2xs text-sky-900">
              قالب هر خط برای «{TYPE_BY_VALUE.get(form.type)?.label}»:
              <code className="mr-1 font-mono font-bold">{TYPE_BY_VALUE.get(form.type)?.hint}</code>
            </div>
            <textarea rows={7} value={bulkText} onChange={e => setBulkText(e.target.value)}
              className={`${inputCls} font-mono text-2xs`}
              placeholder="یک سؤال در هر خط، ستون‌ها با جداکنندهٔ انتخاب‌شده…" />
            {bulkErrors.length > 0 && (
              <div className="mt-2 max-h-28 overflow-auto rounded-lg border border-rose-300 bg-rose-50 p-2 text-2xs text-rose-800">
                {bulkErrors.map((e, i) => <div key={i}>• {e}</div>)}
              </div>
            )}
            <button type="button" onClick={addBulk}
              className="mt-2 rounded-lg bg-emerald-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-800">
              + افزودن خط‌های سالم به فهرست
            </button>
          </div>
        )}

        {/* فهرست زنده */}
        <div className="mt-3 rounded-xl border border-slate-200">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-3 py-2 text-2xs font-bold text-slate-700">
            <span>فهرست سؤال‌ها ({stats.total})</span>
            <span className="text-slate-500">{[...stats.byType].map(([t, n]) => `${TYPE_BY_VALUE.get(t as QuestionType)?.label ?? t}: ${n}`).join(' · ') || 'هنوز سؤالی اضافه نشده'}</span>
          </div>
          <div className="max-h-64 overflow-auto">
            <table className="w-full text-right text-2xs">
              <caption className="sr-only">فهرست سؤال‌های طرح‌شده</caption>
              <thead className="sticky top-0 bg-slate-100 text-slate-600">
                <tr>
                  <th scope="col" className="p-2">#</th>
                  <th scope="col" className="p-2">نوع</th>
                  <th scope="col" className="p-2">صورت سؤال</th>
                  <th scope="col" className="p-2">بارم</th>
                  <th scope="col" className="p-2">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {drafts.map((d, i) => (
                  <tr key={d.id} className="border-b border-slate-100">
                    <th scope="row" className="p-2 font-normal text-slate-500">{i + 1}</th>
                    <td className="p-2">{TYPE_BY_VALUE.get(d.type)?.label ?? d.type}</td>
                    <td className="max-w-md truncate p-2">{d.stem}</td>
                    <td className="p-2">{d.score}</td>
                    <td className="p-2 whitespace-nowrap">
                      <button type="button" onClick={() => startEdit(d)} className="ml-2 font-bold text-sky-700 hover:underline">ویرایش</button>
                      <button type="button" onClick={() => setDrafts(ds => ds.filter(x => x.id !== d.id))} className="font-bold text-rose-700 hover:underline">حذف</button>
                    </td>
                  </tr>
                ))}
                {!drafts.length && <tr><td colSpan={5} className="p-4 text-center text-slate-400">از فرم بالا یا متن انبوه سؤال اضافه کنید.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>

        {preview && (
          <div className={`mt-3 rounded-xl border p-2.5 text-2xs ${preview.ok ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-rose-300 bg-rose-50 text-rose-900'}`}>
            {preview.ok
              ? preview.inserted != null
                ? `ثبت شد: ${preview.inserted} سؤالِ نو · ${preview.addedToExam ?? 0} به آزمون اضافه شد · ${preview.skipped ?? 0} تکراری رد شد.`
                : `پیش‌نمایش سرور: ${preview.total} سطر · سالم ${preview.okCount} · خطادار ${preview.errorCount}`
              : preview.error}
            {(preview.rows ?? []).filter(r => !r.ok).slice(0, 8).map((r, i) => (
              <div key={i}>• {r.sheet ? `${r.sheet}:${r.line}` : `سطر ${r.line}`}: {r.errors.join('؛ ')}</div>
            ))}
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
          <button type="button" disabled={busy || !drafts.length} onClick={() => submit('preview')}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 disabled:opacity-50">
            {busy ? 'در حال بررسی…' : 'پیش‌نمایش سرور'}
          </button>
          <button type="button" disabled={busy || !drafts.length} onClick={() => submit('commit')}
            className="rounded-lg bg-emerald-700 px-4 py-1.5 text-xs font-bold text-white disabled:opacity-50">
            ثبت مستقیم در بانک سؤال
          </button>
          <button type="button" disabled={!drafts.length} onClick={downloadDrafts}
            className="rounded-lg border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-bold text-sky-800 disabled:opacity-50">
            دانلود اکسل پرشده
          </button>
          <button type="button" onClick={onClose} className="mr-auto text-xs font-bold text-slate-500">بستن</button>
        </div>
      </div>
    </div>
  );
}
