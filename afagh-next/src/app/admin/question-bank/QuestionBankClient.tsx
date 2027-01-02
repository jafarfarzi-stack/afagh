'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import QuestionAuthoringStudio from '@/components/QuestionAuthoringStudio';
import { optionLabelByIndexFa } from '@/lib/option-labels';
import type { QuestionType } from '@/lib/online-exam-types';
import { askConfirm } from '@/lib/ui-feedback';
import { examFileUrl } from '@/lib/exam-file-url';
import type { Draft as AuthoringDraft } from '@/lib/online-exam-authoring';
import QuestionRichText from '@/components/exam/QuestionRichText';
import { normalizeQuestionMedia, type QuestionMediaItem } from '@/lib/question-media';
import {
  createBankAction, deleteBankAction, deleteQuestionAction, saveQuestionAction, setQuestionStatusAction, updateBankAction,
  type BankQuestionInput,
} from './actions';

type OptionProp = { label: string; body: string; isCorrect: boolean; matchKey: string | null };
type ItemProp = {
  id: number;
  type: string;
  stem: string;
  courseId: number | null;
  bankId: number | null;
  score: number;
  negativeScore: number;
  difficulty: number | null;
  topicTags: string | null;
  explanation: string | null;
  status: string;
  usageCount: number;
  updatedAt: string | null;
  answerKey: unknown;
  options: OptionProp[];
  mediaJson?: unknown;
};
type CourseProp = { id: number; code: string; title: string };
type BankProp = { id: number; name: string; courseId: number | null; courseTitle: string | null; courseCode: string | null; description: string | null; questionCount: number };

type LooseKey = {
  kind?: string;
  correctLabels?: string[];
  accepted?: (string | number)[];
  tolerance?: number;
  pairs?: Record<string, string>;
  order?: string[];
} | null;

type Draft = {
  id?: number;
  type: QuestionType;
  stem: string;
  courseId: string;
  bankId: string;
  score: string;
  negativeScore: string;
  difficulty: string;
  topicTags: string;
  explanation: string;
  status: 'DRAFT' | 'APPROVED' | 'RETIRED';
  options: { body: string; isCorrect: boolean; matchKey: string }[];
  tf: 'TRUE' | 'FALSE';
  shortAnswers: string;
  numericAnswers: string;
  tolerance: string;
  media: QuestionMediaItem[];
};

const TYPE_LABELS: Record<string, string> = {
  MCQ_SINGLE: 'چندگزینه‌ای تک‌پاسخ',
  MCQ_MULTI: 'چندگزینه‌ای چندپاسخ',
  TRUE_FALSE: 'درست / غلط',
  SHORT_ANSWER: 'پاسخ کوتاه',
  NUMERICAL: 'عددی',
  MATCHING: 'جورکردنی',
  ORDERING: 'مرتب‌سازی',
  ESSAY: 'تشریحی',
  DESCRIPTION: 'توضیح (بدون پاسخ)',
};

const STATUS_LABELS: Record<string, string> = {
  DRAFT: 'پیش‌نویس',
  APPROVED: 'تأییدشده',
  RETIRED: 'بایگانی',
};

const TYPES = Object.keys(TYPE_LABELS) as QuestionType[];
const CREATABLE_TYPES = TYPES.filter(t => t !== 'DESCRIPTION');

const n = (s: string) => s.toLowerCase().replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/ك/g, 'ک').replace(/ي/g, 'ی');

const emptyDraft = (presetBankId = '', presetCourseId = ''): Draft => ({
  type: 'MCQ_SINGLE',
  stem: '',
  courseId: presetCourseId,
  bankId: presetBankId,
  score: '1',
  negativeScore: '0',
  difficulty: '3',
  topicTags: '',
  explanation: '',
  status: 'DRAFT',
  options: [
    { body: '', isCorrect: false, matchKey: '' },
    { body: '', isCorrect: false, matchKey: '' },
  ],
  tf: 'TRUE',
  shortAnswers: '',
  numericAnswers: '',
  tolerance: '0',
  media: [],
});

function draftFrom(item: ItemProp): Draft {
  const k = item.answerKey as LooseKey;
  return {
    id: item.id,
    type: item.type as QuestionType,
    stem: item.stem,
    courseId: item.courseId ? String(item.courseId) : '',
    bankId: item.bankId ? String(item.bankId) : '',
    score: String(item.score),
    negativeScore: String(item.negativeScore),
    difficulty: item.difficulty ? String(item.difficulty) : '',
    topicTags: item.topicTags ?? '',
    explanation: item.explanation ?? '',
    status: item.status === 'APPROVED' || item.status === 'RETIRED' ? item.status : 'DRAFT',
    options: item.options.length
      ? item.options.map(o => ({ body: o.body, isCorrect: o.isCorrect, matchKey: o.matchKey ?? '' }))
      : [{ body: '', isCorrect: false, matchKey: '' }, { body: '', isCorrect: false, matchKey: '' }],
    tf: k?.kind === 'CHOICE' && (k.correctLabels ?? []).includes('TRUE') ? 'TRUE' : 'FALSE',
    shortAnswers: k?.kind === 'TEXT' ? (k.accepted ?? []).join('|') : '',
    numericAnswers: k?.kind === 'NUMERIC' ? (k.accepted ?? []).join('|') : '',
    tolerance: k?.kind === 'NUMERIC' ? String(k.tolerance ?? 0) : '0',
    media: normalizeQuestionMedia(item.mediaJson),
  };
}

function buildAnswerKey(d: Draft) {
  if (d.type === 'TRUE_FALSE') return { kind: 'CHOICE' as const, correctLabels: [d.tf] };
  if (d.type === 'SHORT_ANSWER' || d.type === 'RANDOM_MATCHING') {
    return { kind: 'TEXT' as const, accepted: d.shortAnswers.split('|').map(s => s.trim()).filter(Boolean) };
  }
  if (d.type === 'NUMERICAL') {
    return {
      kind: 'NUMERIC' as const,
      accepted: d.numericAnswers.split(/[|,]/).map(s => Number(s.trim())).filter(x => Number.isFinite(x)),
      tolerance: Math.max(0, Number(d.tolerance) || 0),
    };
  }
  if (d.type === 'ESSAY') return { kind: 'MANUAL' as const };
  return null;
}

type PreviewRow = { line: number; sheet?: string; ok: boolean; errors: string[]; type: string | null; stem: string; options: string[] };
type Preview = { ok: boolean; error?: string; total?: number; okCount?: number; errorCount?: number; rows?: PreviewRow[]; sheet?: string; sheetNames?: string[] };

type InitialFilters = { q: string; type: string; course: string; bank: string; status: string; difficulty: string; topic: string };

export default function QuestionBankClient({
  items, banks, courses, allCourses, stats: serverStats, filteredTotal, initialFilters,
}: {
  items: ItemProp[]; banks: BankProp[]; courses: CourseProp[]; allCourses?: CourseProp[];
  stats?: { total: number; approved: number; draft: number; retired: number };
  filteredTotal?: number;
  initialFilters?: InitialFilters;
}) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [toast, setToast] = useState<string | null>(null);

  const [q, setQ] = useState(initialFilters?.q ?? '');
  const [typeFilter, setTypeFilter] = useState(initialFilters?.type ?? '');
  const [courseFilter, setCourseFilter] = useState(initialFilters?.course ?? '');
  const [bankFilter, setBankFilter] = useState(initialFilters?.bank ?? '');
  const [statusFilter, setStatusFilter] = useState(initialFilters?.status ?? '');
  const [difficultyFilter, setDifficultyFilter] = useState(initialFilters?.difficulty ?? '');
  const [topicFilter, setTopicFilter] = useState(initialFilters?.topic ?? '');

  const [bankModal, setBankModal] = useState<{ id?: number; name: string; courseId: string; description: string } | null>(null);

  const applyFilters = (next: {
    q?: string; type?: string; course?: string; bank?: string; status?: string; difficulty?: string; topic?: string;
  }) => {
    const p = new URLSearchParams();
    const merged = { q, type: typeFilter, course: courseFilter, bank: bankFilter, status: statusFilter, difficulty: difficultyFilter, topic: topicFilter, ...next };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const qs = p.toString();
    router.replace(qs ? `/admin/question-bank?${qs}` : '/admin/question-bank');
  };

  const [draft, setDraft] = useState<Draft | null>(null);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [mediaError, setMediaError] = useState('');

  const uploadQuestionImage = async (file: File | undefined) => {
    if (!file || !draft) return;
    setMediaBusy(true);
    setMediaError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/admin/question-bank/media', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.key) {
        setMediaError(data.error ?? 'بارگذاری تصویر ناموفق بود.');
        return;
      }
      setDraft(d => d && d.media.length < 8 ? { ...d, media: [...d.media, { key: String(data.key), name: data.name }] } : d);
    } catch {
      setMediaError('بارگذاری تصویر ناموفق بود.');
    } finally {
      setMediaBusy(false);
    }
  };

  const [importOpen, setImportOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [studioOpen, setStudioOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [previewId, setPreviewId] = useState<number | null>(null);
  const [bulkBank, setBulkBank] = useState('');
  const [bulkTag, setBulkTag] = useState('');
  const [importCourse, setImportCourse] = useState('');
  const [importStatus, setImportStatus] = useState<'DRAFT' | 'APPROVED'>('DRAFT');
  const [allSheets, setAllSheets] = useState(true);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [importBusy, setImportBusy] = useState(false);
  const [pdfImportOpen, setPdfImportOpen] = useState(false);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfPreview, setPdfPreview] = useState<{ drafts: AuthoringDraft[]; warnings: string[]; total: number; error?: string } | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  useEffect(() => {
    if (!initialFilters) return;
    setQ(initialFilters.q); setTypeFilter(initialFilters.type); setCourseFilter(initialFilters.course);
    setBankFilter(initialFilters.bank); setStatusFilter(initialFilters.status);
    setDifficultyFilter(initialFilters.difficulty); setTopicFilter(initialFilters.topic);
  }, [initialFilters]);

  const courseTitle = (id: number | null) => (id ? (courses.find(c => c.id === id) ?? allCourses?.find(c => c.id === id))?.title ?? `#${id}` : 'عمومی');
  const bankTitle = (id: number | null) => (id ? banks.find(b => b.id === id)?.name ?? `بانک #${id}` : 'بدون بانک');

  const shown = useMemo(() => {
    const needle = n(q.trim());
    return items.filter(it => {
      if (typeFilter && it.type !== typeFilter) return false;
      if (courseFilter === 'general') { if (it.courseId != null) return false; }
      else if (courseFilter && String(it.courseId ?? '') !== courseFilter) return false;
      if (bankFilter === 'none') { if (it.bankId != null) return false; }
      else if (bankFilter) { if (String(it.bankId ?? '') !== bankFilter) return false; }
      // پیش‌فرض: سؤال‌های بدون بانک در فهرست نمی‌آیند (با دکمهٔ «بدون بانک» قابل دیدن‌اند)
      else if (it.bankId == null) return false;
      if (statusFilter && it.status !== statusFilter) return false;
      if (difficultyFilter && String(it.difficulty ?? '') !== difficultyFilter) return false;
      if (topicFilter && !n(it.topicTags ?? '').includes(n(topicFilter.trim()))) return false;
      if (!needle) return true;
      return n(`${it.stem} ${it.topicTags ?? ''} ${courseTitle(it.courseId)} ${bankTitle(it.bankId)}`).includes(needle);
    });
  }, [items, q, typeFilter, courseFilter, bankFilter, statusFilter, difficultyFilter, topicFilter, banks]);

  /** تعداد سؤال‌های بدون بانک که در فیلتر پیش‌فرض از فهرست پنهان می‌شوند (برای پیام راهنما) */
  const hiddenNoBank = useMemo(() => items.filter(it => it.bankId == null).length, [items]);

  const stats = useMemo(() => serverStats ?? ({
    total: items.length,
    approved: items.filter(i => i.status === 'APPROVED').length,
    draft: items.filter(i => i.status === 'DRAFT').length,
    retired: items.filter(i => i.status === 'RETIRED').length,
  }), [items, serverStats]);

  // بهبود عملیاتی: نمای دسته‌بندی‌شده — تا پیش از این همهٔ سؤال‌ها در یک جدول
  // یکنواخت ریخته می‌شد و بانک/موضوع قابل تفکیک نبود. گروه‌بندی پیش‌فرض: بانک.
  const [viewMode, setViewMode] = useState<'grouped' | 'flat'>('grouped');
  const [groupBy, setGroupBy] = useState<'bank' | 'type' | 'topic'>('bank');

  const groupKeyOf = (it: typeof items[number]): string => {
    if (groupBy === 'type') return TYPE_LABELS[it.type] ?? it.type;
    if (groupBy === 'topic') return it.topicTags?.split(/[،,;]/)[0]?.trim() || 'بدون موضوع';
    return `${bankTitle(it.bankId)} · ${courseTitle(it.courseId)}`;
  };

  const grouped = useMemo(() => {
    if (viewMode !== 'grouped') return [] as [string, typeof items][];
    const map = new Map<string, typeof items>();
    for (const it of shown) {
      const key = groupKeyOf(it);
      const list = map.get(key);
      if (list) list.push(it);
      else map.set(key, [it]);
    }
    return [...map.entries()].sort((a, b) => b[1].length - a[1].length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, viewMode, groupBy]);

  const allShownSelected = shown.length > 0 && shown.every(it => selectedIds.has(it.id));
  const selectedCount = shown.filter(it => selectedIds.has(it.id)).length;
  const toggleSelect = (id: number) => setSelectedIds(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const toggleSelectAll = () => setSelectedIds(prev => {
    const n = new Set(prev);
    if (allShownSelected) shown.forEach(it => n.delete(it.id)); else shown.forEach(it => n.add(it.id));
    return n;
  });
  const clearSelection = () => setSelectedIds(new Set());
  const selectedShownIds = () => shown.filter(it => selectedIds.has(it.id)).map(it => it.id);

  const bulkSetStatus = (status: 'DRAFT' | 'APPROVED' | 'RETIRED') => {
    const ids = selectedShownIds();
    if (!ids.length) return;
    start(async () => {
      for (const id of ids) { try { await setQuestionStatusAction(id, status); } catch {} }
      clearSelection();
      setToast(`وضعیت ${ids.length} سؤال تغییر کرد.`);
      router.refresh();
    });
  };
  const bulkMoveToBank = () => {
    const ids = selectedShownIds();
    if (!ids.length || !bulkBank) { setToast('بانک مقصد را انتخاب کنید.'); return; }
    const targetId = Number(bulkBank);
    start(async () => {
      for (const it of shown.filter(x => ids.includes(x.id))) {
        try {
          await saveQuestionAction({
            id: it.id, type: it.type as QuestionType, stem: it.stem, courseId: it.courseId, bankId: targetId,
            score: it.score, negativeScore: it.negativeScore, difficulty: it.difficulty, topicTags: it.topicTags,
            explanation: it.explanation, status: it.status as 'DRAFT'|'APPROVED'|'RETIRED',
            options: (it.options || []).map(o => ({ body: o.body, isCorrect: o.isCorrect, matchKey: o.matchKey })),
            answerKey: it.answerKey as any, mediaJson: (it.mediaJson as any) ?? undefined,
          });
        } catch {}
      }
      clearSelection();
      setToast(`${ids.length} سؤال به بانک مقصد منتقل شد.`);
      router.refresh();
    });
  };
  const bulkAddTag = () => {
    const ids = selectedShownIds();
    const tag = bulkTag.trim();
    if (!ids.length || !tag) { setToast('برچسب را وارد کنید.'); return; }
    start(async () => {
      for (const it of shown.filter(x => ids.includes(x.id))) {
        const tags = (it.topicTags || '').split(/[,،]/).map(t=>t.trim()).filter(Boolean);
        if (tags.includes(tag)) continue;
        tags.push(tag);
        try {
          await saveQuestionAction({
            id: it.id, type: it.type as QuestionType, stem: it.stem, courseId: it.courseId, bankId: it.bankId,
            score: it.score, negativeScore: it.negativeScore, difficulty: it.difficulty, topicTags: tags.join('، '),
            explanation: it.explanation, status: it.status as 'DRAFT'|'APPROVED'|'RETIRED',
            options: (it.options || []).map(o => ({ body: o.body, isCorrect: o.isCorrect, matchKey: o.matchKey })),
            answerKey: it.answerKey as any, mediaJson: (it.mediaJson as any) ?? undefined,
          });
        } catch {}
      }
      setBulkTag('');
      clearSelection();
      setToast(`برچسب «${tag}» به ${ids.length} سؤال افزوده شد.`);
      router.refresh();
    });
  };
  const bulkDelete = async () => {
    const ids = selectedShownIds();
    if (!ids.length) return;
    const ok = await askConfirm({ title: `حذف ${ids.length} سؤال`, body: `این ${ids.length} سؤال حذف می‌شوند. سؤال‌هایی که در آزمون استفاده شده‌اند ممکن است حذف نشوند.`, confirmText: 'حذف', danger: true });
    if (!ok) return;
    start(async () => {
      let deleted = 0; let failed = 0;
      for (const id of ids) {
        try { const r = await deleteQuestionAction(id); if (r?.ok) deleted++; else failed++; } catch { failed++; }
      }
      clearSelection();
      setToast(`حذف شد: ${deleted}${failed ? ` | ناموفق: ${failed}` : ''}`);
      router.refresh();
    });
  };

  const selectedBank = bankFilter && bankFilter !== 'none' ? banks.find(b => String(b.id) === bankFilter) ?? null : null;

  /** طرح سریع «سؤال مشابه»: کلونِ سؤال فعلی به‌عنوان سؤال تازه — نوع، بارم، بانک/درس
   *  و تعداد گزینه‌ها حفظ می‌شود؛ فقط صورت سؤال و کلید و رسانه خالی می‌شود تا استاد
   *  از الگو سریع تایپ کند. نشان گزینهٔ درست هم حفظ می‌ماند تا دوباره انتخاب نکند. */
  const cloneAsNew = (it: ItemProp) => {
    const base = draftFrom(it);
    setDraft({
      ...base,
      id: 0,
      stem: '',
      status: 'DRAFT',
      options: base.options.map(o => ({ ...o, body: '', matchKey: '' })),
      media: [],
      explanation: '',
      shortAnswers: base.type === 'SHORT_ANSWER' || base.type === 'RANDOM_MATCHING' ? '' : base.shortAnswers,
      numericAnswers: base.type === 'NUMERICAL' ? '' : base.numericAnswers,
      tolerance: base.type === 'NUMERICAL' ? base.tolerance : '0',
    });
  };

  /** ردیف سؤال — مشترک بین نمای گروه‌بندی‌شده و پیوسته */
  const rowFor = (it: typeof items[number]) => (
    <tr key={it.id} className={`border-b border-slate-100 align-top hover:bg-slate-50 ${selectedIds.has(it.id) ? 'bg-sky-50/60' : ''}`}>
      <td className="p-2.5 text-center">
        <input type="checkbox" checked={selectedIds.has(it.id)} onChange={() => toggleSelect(it.id)} aria-label={`انتخاب سؤال ${it.id}`} className="h-4 w-4 rounded border-slate-300" />
      </td>
      <td className="p-2.5 whitespace-nowrap text-2xs text-slate-600">{TYPE_LABELS[it.type] ?? it.type}</td>
      <td className="max-w-md p-2.5">
        <div className="line-clamp-2 font-medium text-slate-800">{it.stem}</div>
        {it.topicTags && <div className="mt-1 text-2xs text-slate-400">{it.topicTags}</div>}
      </td>
      <td className="p-2.5 text-2xs text-slate-600">
        <div className="font-bold text-slate-700">{bankTitle(it.bankId)}</div>
        <div>{courseTitle(it.courseId)}</div>
      </td>
      <td className="p-2.5 font-bold text-slate-700">{it.score}</td>
      <td className="p-2.5 text-2xs text-slate-600">{it.difficulty ?? '—'}</td>
      <td className="p-2.5">
        <span className={`rounded px-1.5 py-0.5 text-2xs font-bold ${it.status === 'APPROVED' ? 'bg-emerald-100 text-emerald-800' : it.status === 'RETIRED' ? 'bg-slate-200 text-slate-600' : 'bg-amber-100 text-amber-800'}`}>{STATUS_LABELS[it.status] ?? it.status}</span>
      </td>
      <td className="p-2.5 text-2xs text-slate-500">{it.usageCount}</td>
      <td className="p-2.5">
        <div className="flex flex-wrap justify-center gap-2 text-2xs">
          <button onClick={() => setPreviewId(it.id)} className="inline-flex min-h-[36px] items-center px-1.5 font-bold text-slate-700 hover:underline">مشاهده</button>
          <button onClick={() => setDraft(draftFrom(it))} className="inline-flex min-h-[36px] items-center px-1.5 font-bold text-sky-700 hover:underline">ویرایش</button>
          <button onClick={() => cloneAsNew(it)} title="سؤال تازه با همین نوع/بارم/بانک — فقط صورت سؤال را بنویسید"
            className="inline-flex min-h-[36px] items-center px-1.5 font-bold text-violet-700 hover:underline">مشابه</button>
          {it.status !== 'APPROVED' && <button onClick={() => setStatus(it.id, 'APPROVED')} className="inline-flex min-h-[36px] items-center px-1.5 font-bold text-emerald-700 hover:underline">تأیید</button>}
          {it.status !== 'RETIRED' ? (
            <button onClick={() => setStatus(it.id, 'RETIRED')} className="inline-flex min-h-[36px] items-center px-1.5 font-bold text-amber-700 hover:underline">بایگانی</button>
          ) : (
            <button onClick={() => setStatus(it.id, 'DRAFT')} className="inline-flex min-h-[36px] items-center px-1.5 font-bold text-slate-700 hover:underline">بازگردانی</button>
          )}
          <button onClick={() => remove(it.id)} className="inline-flex min-h-[36px] items-center px-1.5 font-bold text-rose-700 hover:underline">حذف</button>
        </div>
      </td>
    </tr>
  );

  const save = () => {
    if (!draft) return;
    start(async () => {
      const payload: BankQuestionInput = {
        id: draft.id,
        type: draft.type,
        stem: draft.stem,
        courseId: draft.courseId ? Number(draft.courseId) : null,
        bankId: draft.bankId ? Number(draft.bankId) : null,
        score: Number(draft.score),
        negativeScore: Number(draft.negativeScore),
        difficulty: draft.difficulty ? Number(draft.difficulty) : null,
        topicTags: draft.topicTags,
        explanation: draft.explanation,
        status: draft.status,
        options: draft.options.filter(o => o.body.trim() !== '').map(o => ({ body: o.body, isCorrect: o.isCorrect, matchKey: o.matchKey || null })),
        answerKey: buildAnswerKey(draft) as BankQuestionInput['answerKey'],
        mediaJson: draft.media,
      };
      const r = await saveQuestionAction(payload);
      if (!r.ok) { setToast(r.error); return; }
      setDraft(null);
      setToast('سؤال ذخیره شد.');
      router.refresh();
    });
  };

  const setStatus = (id: number, status: 'DRAFT' | 'APPROVED' | 'RETIRED') => {
    start(async () => {
      const r = await setQuestionStatusAction(id, status);
      if (!r.ok) { setToast(r.error); return; }
      setToast('وضعیت سؤال تغییر کرد.');
      router.refresh();
    });
  };

  const remove = async (id: number) => {
    const ok = await askConfirm({ title: 'حذف سؤال', body: 'این سؤال از بانک پاک می‌شود. آزمون‌های منتشرشده به snapshot خودشان ادامه می‌دهند و آسیب نمی‌بینند؛ فقط اگر در پیش‌نویس آزمونی باشد ابتدا باید از همان آزمون حذف شود.', confirmText: 'حذف', danger: true });
    if (!ok) return;
    start(async () => {
      const r = await deleteQuestionAction(id);
      if (!r.ok) { setToast(r.error); return; }
      setToast('سؤال حذف شد.');
      router.refresh();
    });
  };

  const saveBank = () => {
    if (!bankModal) return;
    start(async () => {
      const payload = { name: bankModal.name, courseId: bankModal.courseId ? Number(bankModal.courseId) : null, description: bankModal.description };
      const r = bankModal.id ? await updateBankAction({ id: bankModal.id, ...payload }) : await createBankAction(payload);
      if (!r.ok) { setToast(r.error); return; }
      setBankModal(null);
      setToast(bankModal.id ? 'بانک سؤال به‌روزرسانی شد.' : 'بانک سؤال ساخته شد.');
      router.refresh();
    });
  };

  const removeBank = async (b: BankProp) => {
    const ok = await askConfirm({ title: 'حذف بانک سؤال', body: `بانک «${b.name}» حذف شود؟ سؤال‌های داخل آن حذف نمی‌شوند و فقط بدون بانک می‌مانند.`, confirmText: 'حذف بانک', danger: true });
    if (!ok) return;
    start(async () => {
      const r = await deleteBankAction(b.id);
      if (!r.ok) { setToast(r.error); return; }
      if (bankFilter === String(b.id)) applyFilters({ bank: '' });
      setToast('بانک سؤال حذف شد.');
      router.refresh();
    });
  };

  const doImport = async (mode: 'preview' | 'commit') => {
    if (!file) { setToast('اول فایل اکسل یا CSV را انتخاب کنید.'); return; }
    setImportBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('mode', mode);
      if (importCourse) fd.append('courseId', importCourse);
      fd.append('status', importStatus);
      fd.append('allSheets', allSheets ? '1' : '0');
      if (!allSheets && selectedSheet) fd.append('sheet', selectedSheet);
      const res = await fetch('/api/admin/question-bank/import', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setPreview({ ok: false, error: data.error ?? 'واردسازی ناموفق بود.', rows: data.rows ?? [] });
        return;
      }
      if (mode === 'preview') {
        setPreview(data as Preview);
      } else {
        setImportOpen(false); setFile(null); setPreview(null);
        setToast(`${data.inserted} سؤال ثبت شد${data.skipped ? ` — ${data.skipped} تکراری رد شد` : ''}.`);
        router.refresh();
      }
    } catch {
      setPreview({ ok: false, error: 'ارتباط با سامانه برقرار نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.' });
    } finally {
      setImportBusy(false);
    }
  };

  /**
   * واردسازی از فایل PDF — متن PDF خوانده می‌شود و با همان موتور «طرح سؤال»
   * (exam-file-import) به پیش‌نویس تبدیل می‌شود؛ خروجی همیشه پیش از ثبت
   * پیش‌نمایش می‌شود. ثبت نهایی از همان مسیر امنِ واردسازی اکسل انجام می‌شود
   * (buildDraftsXlsx → /api/admin/question-bank/import) تا اعتبارسنجی سرور و
   * تشخیص تکراری‌ها یکسان باشد.
   */
  const doPdfImport = async (mode: 'preview' | 'commit') => {
    if (!pdfFile) { setToast('یک فایل PDF انتخاب کنید.'); return; }
    setPdfBusy(true);
    try {
      const { extractPdfText, looksLikeReadableText } = await import('@/lib/exam-pdf-text');
      const text = await extractPdfText(pdfFile);
      if (!looksLikeReadableText(text)) {
        setPdfPreview({ drafts: [], warnings: ['متن قابل‌خواندن از این PDF به دست نیامد (اسکن‌شده است؟). PDF متنی بدهید یا صفحات را به‌صورت تصویر بارگذاری کنید.'], total: 0 });
        return;
      }
      const { parseExamTextToDrafts } = await import('@/lib/exam-file-import');
      const { emptyDraft } = await import('@/lib/online-exam-authoring');
      const base = { ...emptyDraft('MCQ_SINGLE'), status: importStatus };
      const { drafts, warnings } = parseExamTextToDrafts(text, base);
      if (!drafts.length) {
        setPdfPreview({ drafts: [], warnings: warnings.length ? warnings : ['سؤالی از این PDF استخراج نشد.'], total: 0 });
        return;
      }
      setPdfPreview({ drafts, warnings, total: drafts.length });
      if (mode === 'preview') return;

      const { buildDraftsXlsx } = await import('@/lib/online-exam-authoring');
      const xlsx = buildDraftsXlsx(drafts);
      const fd = new FormData();
      fd.append('file', new File([xlsx as unknown as BlobPart], 'pdf-import-questions.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }));
      fd.append('mode', 'commit');
      fd.append('allSheets', '1');
      if (importCourse) fd.append('courseId', importCourse);
      fd.append('status', importStatus);
      const res = await fetch('/api/admin/question-bank/import', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        const msg = data.error ?? 'ثبت سؤال‌های استخراج‌شده ناموفق بود.';
        setPdfPreview(prev => prev ? { ...prev, error: msg } : prev);
        setToast(msg);
        return;
      }
      setPdfImportOpen(false); setPdfFile(null); setPdfPreview(null);
      setToast(`${data.inserted ?? drafts.length} سؤال ثبت شد${data.skipped ? ` — ${data.skipped} تکراری رد شد` : ''}.`);
      router.refresh();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'خطا در پردازش PDF';
      setPdfPreview({ drafts: [], warnings: [msg], total: 0 });
      setToast(`خطا در واردسازی PDF: ${msg.slice(0, 100)}`);
    } finally {
      setPdfBusy(false);
    }
  };

  const updateOption = (i: number, patch: Partial<Draft['options'][number]>) => {
    setDraft(d => d ? { ...d, options: d.options.map((o, idx) => idx === i ? { ...o, ...patch } : o) } : d);
  };
  const addOption = () => { setDraft(d => d && d.options.length < 8 ? { ...d, options: [...d.options, { body: '', isCorrect: false, matchKey: '' }] } : d); };
  const removeOption = (i: number) => { setDraft(d => d && d.options.length > 2 ? { ...d, options: d.options.filter((_, idx) => idx !== i) } : d); };
  const moveOption = (i: number, dir: -1 | 1) => {
    setDraft(d => {
      if (!d) return d; const j = i + dir; if (j < 0 || j >= d.options.length) return d;
      const arr = [...d.options]; const tmp = arr[i]!; arr[i] = arr[j]!; arr[j] = tmp; return { ...d, options: arr };
    });
  };

  const onBankChangeInDraft = (bankId: string) => {
    setDraft(d => {
      if (!d) return d;
      const b = banks.find(x => String(x.id) === bankId);
      return { ...d, bankId, courseId: b?.courseId ? String(b.courseId) : d.courseId };
    });
  };

  const showChoice = draft && (draft.type === 'MCQ_SINGLE' || draft.type === 'MCQ_MULTI');
  const showMatch = draft?.type === 'MATCHING';
  const showOrder = draft?.type === 'ORDERING';

  const groupedBanks = useMemo(() => {
    const groups = new Map<string, { key: string; label: string; items: BankProp[] }>();
    for (const b of banks) {
      const key = b.courseId ? `c-${b.courseId}` : 'general';
      const label = b.courseId ? (b.courseTitle ?? `درس #${b.courseId}`) : 'بانک‌های عمومی (بدون درس)';
      const g = groups.get(key) ?? { key, label, items: [] };
      g.items.push(b);
      groups.set(key, g);
    }
    return [...groups.values()].sort((a, b) => a.key === 'general' ? 1 : b.key === 'general' ? -1 : a.label.localeCompare(b.label, 'fa'));
  }, [banks]);

  /** پیام حالت خالی: در فیلتر پیش‌فرض، سؤال‌های بدون بانک پنهان‌اند */
  const emptyMessage = !bankFilter && hiddenNoBank > 0
    ? 'سؤالی در بانک‌ها نیست. برای دیدنِ سؤال‌های بدون بانک، دکمهٔ «بدون بانک» را بزنید و برای هر کدام یک بانک بسازید.'
    : 'سؤالی پیدا نشد.';

  return (
    <div className="space-y-4" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/professor/online-exams" prefetch={false} className="mb-1 inline-flex min-h-[36px] items-center gap-1 text-2xs font-bold text-slate-500 hover:text-sky-700">
            ← بازگشت به آزمون آنلاین
          </Link>
          <h1 className="text-xl font-black text-slate-900">بانک سؤال آزمون آنلاین</h1>
          <p className="text-xs text-slate-500">بانک‌های سؤال را برای درس‌های خاص بسازید، سپس سؤال‌ها را داخل هر بانک مدیریت کنید.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/api/admin/question-bank/template" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50">دانلود قالب اکسل</a>
          <button onClick={() => setStudioOpen(true)} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800">موتور طرح سؤال</button>
          <button onClick={() => { setImportOpen(true); setPreview(null); }} className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100">واردسازی انبوه (فایل)</button>
          <button onClick={() => { setPdfImportOpen(true); setPdfPreview(null); setPdfFile(null); }} className="rounded-lg border border-purple-300 bg-purple-50 px-3 py-2 text-xs font-bold text-purple-800 hover:bg-purple-100">واردسازی از PDF</button>
          <button onClick={() => setDraft(emptyDraft(bankFilter !== 'none' && bankFilter ? bankFilter : '', selectedBank?.courseId ? String(selectedBank.courseId) : (courseFilter && courseFilter !== 'general' ? courseFilter : '')))} className="rounded-lg bg-sky-700 px-4 py-2 text-xs font-bold text-white hover:bg-sky-800">+ سؤال جدید</button>
        </div>
      </div>

      {toast && (
        <div className="flex items-center justify-between rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <span>{toast}</span>
          <button onClick={() => setToast(null)} className="font-bold">×</button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {[
          ['کل سؤال‌ها', stats.total, 'bg-white'],
          ['تأییدشده', stats.approved, 'bg-emerald-50 border-emerald-200'],
          ['پیش‌نویس', stats.draft, 'bg-amber-50 border-amber-200'],
          ['بایگانی', stats.retired, 'bg-slate-100'],
        ].map(([label, value, cls]) => (
          <div key={String(label)} className={`rounded-xl border border-slate-200 p-3 ${cls}`}>
            <div className="text-2xs text-slate-500">{label}</div>
            <div className="text-xl font-black text-slate-900">{String(value)}</div>
          </div>
        ))}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-slate-900">بانک‌های سؤال</h2>
            <p className="text-2xs text-slate-500">برای هر درس خاص یک یا چند بانک بسازید و سؤال‌ها را داخل آن نگه دارید.</p>
          </div>
          <button onClick={() => setBankModal({ name: '', courseId: courseFilter && courseFilter !== 'general' ? courseFilter : '', description: '' })}
            className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800">+ بانک جدید برای درس</button>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button onClick={() => applyFilters({ bank: '' })} title="فقط سؤال‌هایی که در یکی از بانک‌ها هستند"
            className={`rounded-full border px-3 py-1.5 text-2xs font-bold ${!bankFilter ? 'border-sky-600 bg-sky-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>
            در بانک‌ها
          </button>
          <button onClick={() => applyFilters({ bank: 'none' })}
            className={`rounded-full border px-3 py-1.5 text-2xs font-bold ${bankFilter === 'none' ? 'border-amber-600 bg-amber-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>
            بدون بانک
          </button>
        </div>

        {banks.length === 0 ? (
          <div className="mt-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-xs text-slate-600">
            هنوز بانکی نساخته‌اید. با دکمهٔ «بانک جدید برای درس» یک بانک برای درس خاص بسازید (مثلاً «بانک میان‌ترم ریاضی ۱»).
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            {groupedBanks.map(g => (
              <div key={g.key}>
                <div className="mb-1.5 text-2xs font-bold text-slate-500">{g.label}</div>
                <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
                  {g.items.map(b => {
                    const active = bankFilter === String(b.id);
                    return (
                      <div key={b.id} className={`rounded-xl border p-3 ${active ? 'border-sky-400 bg-sky-50' : 'border-slate-200 bg-white'}`}>
                        <div className="flex items-start justify-between gap-2">
                          <button onClick={() => applyFilters({ bank: String(b.id), course: b.courseId ? String(b.courseId) : courseFilter })} className="min-w-0 text-right">
                            <div className="truncate text-xs font-black text-slate-900">{b.name}</div>
                            <div className="mt-0.5 text-2xs text-slate-500">{b.courseTitle ? `${b.courseTitle}${b.courseCode ? ` (${b.courseCode})` : ''}` : 'بدون درس (عمومی)'}</div>
                          </button>
                          <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-2xs font-bold text-slate-700">{b.questionCount} سؤال</span>
                        </div>
                        {b.description && <p className="mt-1 line-clamp-2 text-2xs text-slate-500">{b.description}</p>}
                        <div className="mt-2 flex flex-wrap gap-2 text-2xs">
                          <button onClick={() => applyFilters({ bank: String(b.id), course: b.courseId ? String(b.courseId) : '' })} className="font-bold text-sky-700 hover:underline">نمایش سؤال‌ها</button>
                          <button onClick={() => setBankModal({ id: b.id, name: b.name, courseId: b.courseId ? String(b.courseId) : '', description: b.description ?? '' })} className="font-bold text-slate-700 hover:underline">ویرایش</button>
                          <button onClick={() => removeBank(b)} className="font-bold text-rose-700 hover:underline">حذف بانک</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-2">
        <input value={q} onChange={e => setQ(e.target.value)} onBlur={() => applyFilters({ q })} onKeyDown={e => { if (e.key === 'Enter') applyFilters({ q }); }}
          placeholder="جست‌وجو: متن سؤال، برچسب…" className="w-56 rounded-lg border border-slate-300 px-2 py-1.5 text-xs" />
        <select value={bankFilter} onChange={e => { setBankFilter(e.target.value); applyFilters({ bank: e.target.value }); }}
          className="max-w-56 rounded-lg border border-slate-300 px-2 py-1.5 text-xs">
          <option value="">همهٔ بانک‌ها</option>
          <option value="none">بدون بانک</option>
          {banks.map(b => <option key={b.id} value={b.id}>{b.name}{b.courseTitle ? ` — ${b.courseTitle}` : ''}</option>)}
        </select>
        <select value={typeFilter} onChange={e => { setTypeFilter(e.target.value); applyFilters({ type: e.target.value }); }}
          className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs">
          <option value="">همهٔ انواع</option>
          {TYPES.map(t => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
        </select>
        <select value={courseFilter} onChange={e => { setCourseFilter(e.target.value); applyFilters({ course: e.target.value }); }}
          className="max-w-56 rounded-lg border border-slate-300 px-2 py-1.5 text-xs">
          <option value="">همهٔ درس‌های من</option>
          <option value="general">عمومی</option>
          {(courses.length ? courses : (allCourses ?? [])).map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
        <select value={difficultyFilter} onChange={e => { setDifficultyFilter(e.target.value); applyFilters({ difficulty: e.target.value }); }}
          className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs">
          <option value="">همهٔ سختی‌ها</option>
          {[1, 2, 3, 4, 5].map(d => <option key={d} value={d}>سختی {d}</option>)}
        </select>
        <input value={topicFilter} onChange={e => setTopicFilter(e.target.value)} onBlur={() => applyFilters({ topic: topicFilter })} onKeyDown={e => { if (e.key === 'Enter') applyFilters({ topic: topicFilter }); }}
          placeholder="برچسب / موضوع" className="w-36 rounded-lg border border-slate-300 px-2 py-1.5 text-xs" />
        <select value={statusFilter} onChange={e => { setStatusFilter(e.target.value); applyFilters({ status: e.target.value }); }}
          className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs">
          <option value="">همهٔ وضعیت‌ها</option>
          <option value="DRAFT">پیش‌نویس</option>
          <option value="APPROVED">تأییدشده</option>
          <option value="RETIRED">بایگانی</option>
        </select>
        <button type="button" onClick={() => { setQ(''); setTypeFilter(''); setCourseFilter(''); setBankFilter(''); setStatusFilter(''); setDifficultyFilter(''); setTopicFilter(''); router.replace('/admin/question-bank'); }}
          className="text-2xs font-bold text-sky-700 hover:underline">پاک‌کردن فیلترها</button>
        <span className="mr-auto text-2xs text-slate-500">
          نمایش {shown.length} از {filteredTotal ?? items.length} سؤال مطابق فیلتر
          {!bankFilter && hiddenNoBank > 0 && <b className="text-amber-700"> — {hiddenNoBank} سؤال بدون بانک پنهان است</b>}
        </span>
      </div>

      {/* جابه‌جایی بین نمای دسته‌بندی‌شده (پیش‌فرض) و فهرست پیوسته */}
      <div className="flex flex-wrap items-center gap-2">
        {([['grouped', 'دسته‌بندی‌شده'], ['flat', 'فهرست پیوسته']] as const).map(([k, label]) => (
          <button key={k} type="button" onClick={() => setViewMode(k)}
            className={`min-h-[36px] rounded-lg border px-3 py-1 text-xs font-bold ${viewMode === k
              ? 'border-sky-700 bg-sky-700 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>
            {label}
          </button>
        ))}
  
      {selectedCount > 0 && (
        <div className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-2xl border border-sky-200 bg-sky-50/95 p-3 shadow-sm backdrop-blur">
          <span className="text-xs font-black text-sky-900">{selectedCount} سؤال انتخاب شده</span>
          <select value={bulkBank} onChange={e => setBulkBank(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-2xs">
            <option value="">انتخاب بانک مقصد</option>
            {banks.map(b => <option key={b.id} value={b.id}>{b.name}{b.courseTitle ? ` · ${b.courseTitle}` : ''}</option>)}
          </select>
          <button type="button" onClick={bulkMoveToBank} disabled={busy || !bulkBank} className="rounded-lg border border-sky-300 bg-white px-2.5 py-1.5 text-2xs font-bold text-sky-800 disabled:opacity-50">انتقال</button>
          <span className="mx-1 hidden h-5 w-px bg-sky-200 sm:block" />
          <button type="button" onClick={() => bulkSetStatus('APPROVED')} disabled={busy} className="rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-2xs font-bold text-emerald-800 disabled:opacity-50">تأیید</button>
          <button type="button" onClick={() => bulkSetStatus('RETIRED')} disabled={busy} className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-2xs font-bold text-amber-800 disabled:opacity-50">بایگانی</button>
          <span className="mx-1 hidden h-5 w-px bg-sky-200 sm:block" />
          <input value={bulkTag} onChange={e => setBulkTag(e.target.value)} placeholder="افزودن برچسب" className="w-32 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-2xs" />
          <button type="button" onClick={bulkAddTag} disabled={busy || !bulkTag.trim()} className="rounded-lg border border-violet-300 bg-white px-2.5 py-1.5 text-2xs font-bold text-violet-800 disabled:opacity-50">افزودن برچسب</button>
          <span className="mx-1 hidden h-5 w-px bg-sky-200 sm:block" />
          <button type="button" onClick={bulkDelete} disabled={busy} className="rounded-lg border border-rose-300 bg-white px-2.5 py-1.5 text-2xs font-bold text-rose-700 disabled:opacity-50">حذف گروهی</button>
          <button type="button" onClick={clearSelection} className="mr-auto text-2xs font-bold text-slate-600 hover:underline">پاک‌کردن انتخاب</button>
        </div>
      )}
      {viewMode === 'grouped' && (
          <select value={groupBy} onChange={e => setGroupBy(e.target.value as 'bank' | 'type' | 'topic')}
            className="min-h-[36px] rounded-lg border border-slate-300 px-2 py-1 text-xs">
            <option value="bank">گروه‌بندی: بانک / درس</option>
            <option value="type">گروه‌بندی: نوع سؤال</option>
            <option value="topic">گروه‌بندی: موضوع (برچسب)</option>
          </select>
        )}
      </div>

      {viewMode === 'grouped' && (
        <div className="space-y-2">
          {grouped.map(([gKey, gItems]) => (
            <details key={gKey} open={grouped.length <= 3} className="group rounded-2xl border border-slate-200 bg-white">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-2xl bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-800">
                <span className="flex items-center gap-2">
                  <span className="text-slate-400 transition-transform group-open:rotate-180" aria-hidden="true">▸</span>
                  {gKey}
                </span>
                <span className="rounded bg-sky-100 px-2 py-0.5 text-2xs font-bold text-sky-800">{gItems.length} سؤال</span>
              </summary>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <caption className="sr-only">سؤال‌های گروه: {gKey}</caption>
                  <tbody>
                    {gItems.map(it => rowFor(it))}
                    {gItems.length === 0 && <tr><td className="p-4 text-center text-slate-400">سؤالی در این گروه نیست.</td></tr>}
                  </tbody>
                </table>
              </div>
            </details>
          ))}
          {grouped.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">{emptyMessage}</div>
          )}
        </div>
      )}

      {viewMode === 'flat' && (
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-right text-xs">
          <caption className="sr-only">بانک سؤال آزمون آنلاین</caption>
          <thead>
                        <tr className="bg-slate-100 text-slate-600">
              <th scope="col" className="p-2.5 text-center">
                <input type="checkbox" checked={allShownSelected} onChange={toggleSelectAll} aria-label="انتخاب همه" className="h-4 w-4 rounded border-slate-300" />
              </th>
              <th scope="col" className="p-2.5">نوع</th>
              <th scope="col" className="p-2.5">صورت سؤال</th>
              <th scope="col" className="p-2.5">بانک / درس</th>
              <th scope="col" className="p-2.5">بارم</th>
              <th scope="col" className="p-2.5">سختی</th>
              <th scope="col" className="p-2.5">وضعیت</th>
              <th scope="col" className="p-2.5">دفعات استفاده</th>
              <th scope="col" className="p-2.5 text-center">عملیات</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(it => rowFor(it))}
            {shown.length === 0 && <tr><td colSpan={9} className="p-8 text-center text-sm text-slate-500">{emptyMessage}</td></tr>}
          </tbody>
        </table>
      </div>
      )}
      {/* مودال بانک */}
      {bankModal && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-3">
          <div className="my-6 w-full max-w-xl rounded-2xl bg-white p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
              <h2 className="font-black text-slate-900">{bankModal.id ? 'ویرایش بانک سؤال' : 'بانک سؤال جدید'}</h2>
              <button onClick={() => setBankModal(null)} className="text-xl text-slate-400">×</button>
            </div>
            <label className="block text-2xs font-bold text-slate-600">نام بانک
              <input value={bankModal.name} onChange={e => setBankModal({ ...bankModal, name: e.target.value })} placeholder="مثلاً: بانک میان‌ترم فصل ۱ تا ۳" className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" />
            </label>
            <label className="mt-3 block text-2xs font-bold text-slate-600">درس (برای بانک درس‌محور)
              <select value={bankModal.courseId} onChange={e => setBankModal({ ...bankModal, courseId: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs">
                <option value="">بدون درس (عمومی)</option>
                {(courses.length ? courses : (allCourses ?? [])).map(c => <option key={c.id} value={c.id}>{c.title}{c.code ? ` (${c.code})` : ''}</option>)}
              </select>
            </label>
            <label className="mt-3 block text-2xs font-bold text-slate-600">توضیح (اختیاری)
              <textarea value={bankModal.description} onChange={e => setBankModal({ ...bankModal, description: e.target.value })} rows={2} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setBankModal(null)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700">انصراف</button>
              <button onClick={saveBank} disabled={busy} className="rounded-lg bg-sky-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{busy ? 'در حال ذخیره…' : 'ذخیرهٔ بانک'}</button>
            </div>
          </div>
        </div>
      )}

      {/* ویرایشگر سؤال */}
      {draft && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-3">
          <div className="my-6 w-full max-w-3xl rounded-2xl bg-white p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
              <h2 className="font-black text-slate-900">{draft.id ? 'ویرایش سؤال' : 'سؤال جدید'}</h2>
              <button onClick={() => setDraft(null)} className="text-xl text-slate-400">×</button>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="block text-2xs font-bold text-slate-600">بانک سؤال
                <select value={draft.bankId} onChange={e => onBankChangeInDraft(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs">
                  <option value="">بدون بانک</option>
                  {banks.map(b => <option key={b.id} value={b.id}>{b.name}{b.courseTitle ? ` — ${b.courseTitle}` : ''}</option>)}
                </select>
              </label>
              <label className="block text-2xs font-bold text-slate-600">نوع سؤال
                <select value={draft.type} onChange={e => setDraft({ ...draft, type: e.target.value as QuestionType })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs">
                  {CREATABLE_TYPES.map(t => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
                </select>
              </label>
              <label className="block text-2xs font-bold text-slate-600">درس {draft.bankId ? <span className="font-normal text-slate-400">(از بانک گرفته می‌شود)</span> : null}
                <select value={draft.courseId} onChange={e => setDraft({ ...draft, courseId: e.target.value })} disabled={!!draft.bankId} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs disabled:bg-slate-100">
                  <option value="">عمومی</option>
                  {courses.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
              </label>
              <label className="block text-2xs font-bold text-slate-600">وضعیت
                <select value={draft.status} onChange={e => setDraft({ ...draft, status: e.target.value as 'DRAFT' | 'APPROVED' })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs">
                  <option value="DRAFT">پیش‌نویس</option>
                  <option value="APPROVED">تأییدشده</option>
                  {draft.status === 'RETIRED' && <option value="RETIRED">بایگانی (حفظ وضعیت)</option>}
                </select>
              </label>
            </div>

            <label className="mt-3 block text-2xs font-bold text-slate-600">صورت سؤال (پشتیبانی از $فرمول$ و **پررنگ**)
              <textarea value={draft.stem} onChange={e => setDraft({ ...draft, stem: e.target.value })} rows={3}
                className="mt-1 w-full rounded-lg border-2 border-slate-600 bg-white px-3 py-2 text-sm leading-7 text-slate-900 focus:border-sky-600 focus:outline-none" />
            </label>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label className="cursor-pointer rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1 text-2xs font-bold text-sky-800">
                {mediaBusy ? 'در حال بارگذاری…' : 'افزودن تصویر'}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" disabled={mediaBusy} onChange={e => { void uploadQuestionImage(e.target.files?.[0]); e.target.value = ''; }} />
              </label>
              <span className="text-2xs text-slate-500">JPG/PNG/WebP — تا ۵ مگابایت — حداکثر ۸ تصویر</span>
            </div>
            {mediaError && <p className="mt-1 text-2xs font-bold text-rose-700">{mediaError}</p>}
            {draft.media.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {draft.media.map(m => (
                  <div key={m.key} className="relative rounded-lg border border-slate-200 bg-slate-50 p-1">
                    <img src={examFileUrl(m.key)} alt={m.name ?? 'تصویر سؤال'} className="h-16 w-16 rounded object-contain" />
                    <button type="button" onClick={() => setDraft({ ...draft, media: draft.media.filter(x => x.key !== m.key) })} aria-label="حذف تصویر" className="absolute -top-2 -left-2 rounded-full bg-rose-600 px-1.5 text-2xs font-bold text-white">×</button>
                  </div>
                ))}
              </div>
            )}

            {/* توضیح درست زیر جعبهٔ صورت سؤال (همان‌جا که استاد متن را می‌نویسد) */}
            <label className="mt-3 block text-2xs font-bold text-slate-600">توضیح / پاسخ تشریحی (اختیاری)
              <textarea value={draft.explanation} onChange={e => setDraft({ ...draft, explanation: e.target.value })} rows={2} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" />
            </label>

            {showChoice && (
              <div className="mt-3">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-2xs font-bold text-slate-600">گزینه‌ها {draft.type === 'MCQ_SINGLE' ? '(یک گزینهٔ درست)' : '(یک یا چند گزینهٔ درست)'}</span>
                  <button onClick={addOption} className="text-2xs font-bold text-sky-700">+ گزینه</button>
                </div>
                <div className="space-y-1.5">
                  {draft.options.map((o, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <input type={draft.type === 'MCQ_SINGLE' ? 'radio' : 'checkbox'} name="correct-option" checked={o.isCorrect}
                        onChange={() => setDraft({ ...draft, options: draft.options.map((x, idx) => ({ ...x, isCorrect: draft.type === 'MCQ_SINGLE' ? idx === i : (idx === i ? !x.isCorrect : x.isCorrect) })) })} />
                      <span className="w-6 text-2xs font-bold text-slate-500">{optionLabelByIndexFa(i)}</span>
                      <input value={o.body} onChange={e => updateOption(i, { body: e.target.value })} placeholder={`متن گزینه ${optionLabelByIndexFa(i)}`} className="flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-xs" />
                      <button onClick={() => removeOption(i)} className="text-2xs text-rose-600">حذف</button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {draft.type === 'TRUE_FALSE' && (
              <label className="mt-3 block text-2xs font-bold text-slate-600">پاسخ درست
                <select value={draft.tf} onChange={e => setDraft({ ...draft, tf: e.target.value as 'TRUE' | 'FALSE' })} className="mt-1 w-40 rounded-lg border border-slate-300 px-2 py-1.5 text-xs">
                  <option value="TRUE">درست</option><option value="FALSE">غلط</option>
                </select>
              </label>
            )}

            {(draft.type === 'SHORT_ANSWER' || draft.type === 'RANDOM_MATCHING') && (
              <label className="mt-3 block text-2xs font-bold text-slate-600">پاسخ‌های قابل قبول (با | جدا کنید، * = هر ادامه‌ای)
                <textarea value={draft.shortAnswers} onChange={e => setDraft({ ...draft, shortAnswers: e.target.value })} rows={2} placeholder="مثلاً روش تحلیلی" className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" />
              </label>
            )}

            {draft.type === 'NUMERICAL' && (
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                <label className="block text-2xs font-bold text-slate-600">مقادیر درست (با | جدا)
                  <input value={draft.numericAnswers} onChange={e => setDraft({ ...draft, numericAnswers: e.target.value })} placeholder="3.14|3.1416" className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" />
                </label>
                <label className="block text-2xs font-bold text-slate-600">تلورانس
                  <input value={draft.tolerance} onChange={e => setDraft({ ...draft, tolerance: e.target.value })} inputMode="decimal" className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" />
                </label>
              </div>
            )}

            {showMatch && (
              <div className="mt-3">
                <div className="mb-1 flex items-center justify-between"><span className="text-2xs font-bold text-slate-600">جفت‌ها (چپ ↔ راست)</span><button onClick={addOption} className="text-2xs font-bold text-sky-700">+ جفت</button></div>
                <div className="space-y-1.5">
                  {draft.options.map((o, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <input value={o.body} onChange={e => updateOption(i, { body: e.target.value })} placeholder="مورد چپ" className="flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-xs" />
                      <span className="text-slate-400" aria-hidden="true">↔</span>
                      <input value={o.matchKey} onChange={e => updateOption(i, { matchKey: e.target.value })} placeholder="مورد راست" className="flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-xs" />
                      <button onClick={() => removeOption(i)} className="text-2xs text-rose-600">حذف</button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {showOrder && (
              <div className="mt-3">
                <div className="mb-1 flex items-center justify-between"><span className="text-2xs font-bold text-slate-600">موارد به ترتیب درست (از بالا به پایین)</span><button onClick={addOption} className="text-2xs font-bold text-sky-700">+ مورد</button></div>
                <div className="space-y-1.5">
                  {draft.options.map((o, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <span className="w-5 text-2xs text-slate-400">{i + 1}</span>
                      <input value={o.body} onChange={e => updateOption(i, { body: e.target.value })} className="flex-1 rounded-lg border border-slate-300 px-2 py-1.5 text-xs" />
                      <button onClick={() => moveOption(i, -1)} className="text-2xs text-slate-600">↑</button>
                      <button onClick={() => moveOption(i, 1)} className="text-2xs text-slate-600">↓</button>
                      <button onClick={() => removeOption(i)} className="text-2xs text-rose-600">حذف</button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(draft.type === 'ESSAY' || draft.type === 'DESCRIPTION') && (
              <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-2 text-2xs text-slate-600">
                {draft.type === 'ESSAY' ? 'پاسخ تشریحی به طور دستی نمره‌دهی می‌شود و کلید خودکار ثبت نمی‌شود.' : 'این نوع فقط متن/توضیح است و نمره ندارد.'}
              </p>
            )}

            <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
              <label className="block text-2xs font-bold text-slate-600">بارم
                <input value={draft.score} onChange={e => setDraft({ ...draft, score: e.target.value })} inputMode="decimal" className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" />
              </label>
              <label className="block text-2xs font-bold text-slate-600">نمرهٔ منفی
                <input value={draft.negativeScore} onChange={e => setDraft({ ...draft, negativeScore: e.target.value })} inputMode="decimal" className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" />
              </label>
              <label className="block text-2xs font-bold text-slate-600">سختی (۱–۵)
                <select value={draft.difficulty} onChange={e => setDraft({ ...draft, difficulty: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs">
                  <option value="">—</option>{[1, 2, 3, 4, 5].map(x => <option key={x} value={x}>{x}</option>)}
                </select>
              </label>
              <label className="block text-2xs font-bold text-slate-600">برچسب‌ها
                <input value={draft.topicTags} onChange={e => setDraft({ ...draft, topicTags: e.target.value })} placeholder="خلاقیت، فصل" className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" />
              </label>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setDraft(null)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700">انصراف</button>
              <button onClick={save} disabled={busy} className="rounded-lg bg-sky-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">{busy ? 'در حال ذخیره…' : 'ذخیرهٔ سؤال'}</button>
            </div>
          </div>
        </div>
      )}

      {/* واردسازی */}
      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-3">
          <div className="my-6 w-full max-w-4xl rounded-2xl bg-white p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
              <h2 className="font-black text-slate-900">واردسازی انبوه سؤال</h2>
              <button onClick={() => { setImportOpen(false); setPreview(null); }} className="text-xl text-slate-400">×</button>
            </div>
            <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-2xs text-sky-900">
              فایل اکسل (xlsx) با یک شیت برای هر نوع سؤال یا CSV. حداکثر ۸۰۰ سؤال در هر فایل.
              <a href="/api/admin/question-bank/template" className="mx-1 font-bold underline">دانلود قالب</a>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
              <label className="block text-2xs font-bold text-slate-600 md:col-span-2">فایل
                <input type="file" accept=".xlsx,.xlsm,.csv,.txt,.xml" onChange={e => { setFile(e.target.files?.[0] ?? null); setPreview(null); }} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" />
              </label>
              <label className="block text-2xs font-bold text-slate-600">درس پیش‌فرض (اختیاری)
                <select value={importCourse} onChange={e => setImportCourse(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs">
                  <option value="">از ستون «کد درس»</option>
                  {courses.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
              </label>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
              <label className="flex items-center gap-2 text-2xs font-bold text-slate-700"><input type="checkbox" checked={allSheets} onChange={e => { setAllSheets(e.target.checked); setPreview(null); }} className="h-3.5 w-3.5 accent-sky-700" />بررسی خودکار همهٔ شیت‌ها</label>
            </div>
            <div className="mt-2 flex items-center gap-3">
              <label className="text-2xs font-bold text-slate-600">وضعیت پس از ثبت:</label>
              <select value={importStatus} onChange={e => setImportStatus(e.target.value as 'DRAFT' | 'APPROVED')} className="rounded-lg border border-slate-300 px-2 py-1 text-xs">
                <option value="DRAFT">پیش‌نویس</option>
                <option value="APPROVED">تأییدشده</option>
              </select>
              <button onClick={() => doImport('preview')} disabled={importBusy || !file} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 disabled:opacity-50">{importBusy ? 'در حال بررسی…' : 'پیش‌نمایش'}</button>
              <button onClick={() => doImport('commit')} disabled={importBusy || !file} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">ثبت نهایی</button>
            </div>
            {preview && (
              <div className="mt-3">
                {preview.error && <div className="mb-2 rounded-lg border border-rose-300 bg-rose-50 p-2 text-xs text-rose-800">{preview.error}</div>}
                {preview.ok && <div className="mb-2 text-xs text-slate-700">شیت: <b>{preview.sheet}</b> — مجموع {preview.total} — سالم {preview.okCount} — خطادار {preview.errorCount}</div>}
                <div className="max-h-72 overflow-auto rounded-xl border border-slate-200">
                  <table className="w-full text-right text-2xs">
                    <caption className="sr-only">پیش‌نمایش واردسازی انبوه سؤال</caption><thead className="sticky top-0 bg-slate-100 text-slate-600"><tr><th scope="col" className="p-2">سطر</th><th scope="col" className="p-2">نوع</th><th scope="col" className="p-2">صورت سؤال</th><th scope="col" className="p-2">گزینه‌ها</th><th scope="col" className="p-2">وضعیت</th><th scope="col" className="p-2">مشکل پیش‌آمد</th></tr></thead>
                    <tbody>
                      {(preview.rows ?? []).map(r => (
                        <tr key={`${r.sheet ?? ''}:${r.line}`} className="border-b border-slate-100">
                          <td className="p-2">{r.sheet ? `${r.sheet}:${r.line}` : r.line}</td>
                          <td className="p-2">{r.type ? TYPE_LABELS[r.type] ?? r.type : '—'}</td>
                          <td className="max-w-xs p-2">{r.stem}</td>
                          <td className="max-w-[200px] truncate p-2 text-slate-600">{(r.options ?? []).filter(Boolean).join(' | ') || '—'}</td>
                          <td className="p-2"><span className={r.ok ? 'font-bold text-emerald-700' : 'font-bold text-rose-700'}>{r.ok ? 'سالم' : 'خطا'}</span></td>
                          <td className="p-2 text-rose-700">{r.errors.join(' — ')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {/* واردسازی از PDF */}
      {pdfImportOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-3">
          <div className="my-6 w-full max-w-4xl rounded-2xl bg-white p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2">
              <h2 className="font-black text-slate-900">واردسازی سؤال از فایل PDF</h2>
              <button onClick={() => { setPdfImportOpen(false); setPdfFile(null); setPdfPreview(null); }} className="text-xl text-slate-400" aria-label="بستن">×</button>
            </div>
            <div className="rounded-xl border border-purple-200 bg-purple-50 p-3 text-2xs text-purple-900">
              متن PDF آزمون خوانده می‌شود و سؤال‌ها به‌صورت پیش‌نویس استخراج می‌شوند. پیش از ثبت، پیش‌نمایش را ببینید و در صورت نیاز فایل را در موتور طرح سؤال ویرایش کنید. PDF اسکن‌شده (تصویری) پشتیبانی نمی‌شود.
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="block text-2xs font-bold text-slate-600">فایل PDF
                <input type="file" accept=".pdf,application/pdf" onChange={e => { setPdfFile(e.target.files?.[0] ?? null); setPdfPreview(null); }} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" />
              </label>
              <label className="block text-2xs font-bold text-slate-600">درس پیش‌فرض (اختیاری)
                <select value={importCourse} onChange={e => setImportCourse(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs">
                  <option value="">از متن سؤال</option>
                  {courses.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
              </label>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <label className="text-2xs font-bold text-slate-600">وضعیت پس از ثبت:</label>
              <select value={importStatus} onChange={e => setImportStatus(e.target.value as 'DRAFT' | 'APPROVED')} className="rounded-lg border border-slate-300 px-2 py-1 text-xs">
                <option value="DRAFT">پیش‌نویس</option>
                <option value="APPROVED">تأییدشده</option>
              </select>
              <button onClick={() => void doPdfImport('preview')} disabled={pdfBusy || !pdfFile} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 disabled:opacity-50">{pdfBusy ? 'در حال خواندن…' : 'پیش‌نمایش'}</button>
              <button onClick={() => void doPdfImport('commit')} disabled={pdfBusy || !pdfFile} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">ثبت نهایی</button>
            </div>
            {pdfPreview && (
              <div className="mt-3">
                {pdfPreview.error && <div className="mb-2 rounded-lg border border-rose-300 bg-rose-50 p-2 text-xs text-rose-800">{pdfPreview.error}</div>}
                <div className="mb-2 text-xs text-slate-700">
                  {pdfPreview.total > 0 ? `${pdfPreview.total} سؤال استخراج شد` : 'سؤالی استخراج نشد'}
                  {pdfPreview.warnings.length > 0 ? ` — ${pdfPreview.warnings.length} هشدار` : ''}
                </div>
                {pdfPreview.warnings.length > 0 && (
                  <ul className="mb-2 list-inside list-disc rounded-lg border border-amber-300 bg-amber-50 p-2 text-2xs text-amber-900">
                    {pdfPreview.warnings.slice(0, 10).map((w, i) => <li key={i}>{w}</li>)}
                  </ul>
                )}
                {pdfPreview.drafts.length > 0 && (
                  <div className="max-h-72 overflow-auto rounded-xl border border-slate-200">
                    <table className="w-full text-right text-2xs">
                      <caption className="sr-only">پیش‌نمایش سؤال‌های استخراج‌شده از PDF</caption>
                      <thead className="sticky top-0 bg-slate-100 text-slate-600">
                        <tr><th scope="col" className="p-2">#</th><th scope="col" className="p-2">نوع</th><th scope="col" className="p-2">صورت سؤال</th><th scope="col" className="p-2">گزینه‌ها</th><th scope="col" className="p-2">کلید</th></tr>
                      </thead>
                      <tbody>
                        {pdfPreview.drafts.map((d, i) => (
                          <tr key={d.id} className="border-b border-slate-100">
                            <td className="p-2 tabular-nums">{(i + 1).toLocaleString('fa-IR')}</td>
                            <td className="p-2">{TYPE_LABELS[d.type] ?? d.type}</td>
                            <td className="max-w-xs p-2">{d.stem}</td>
                            <td className="max-w-[200px] truncate p-2 text-slate-600">{d.options.filter(Boolean).join(' | ') || '—'}</td>
                            <td className="p-2">{d.correct || d.answer || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      {studioOpen && <QuestionAuthoringStudio courses={courses} onClose={() => setStudioOpen(false)} onImported={() => router.refresh()} />}

      {previewId !== null && (() => {
        const it = items.find(x => x.id === previewId);
        if (!it) return null;
        const pMedia = normalizeQuestionMedia(it.mediaJson);
        const key = it.answerKey as any;
        const correctLabels: string[] = Array.isArray(key?.correctLabels) ? key.correctLabels : (Array.isArray(key?.accepted) ? key.accepted.map(String) : (it.options || []).filter(o=>o.isCorrect).map(o=>o.label));
        return (
          <div className="fixed inset-0 z-50 flex justify-end bg-black/30" onClick={() => setPreviewId(null)}>
            <div className="h-full w-full max-w-2xl overflow-y-auto bg-white p-5 shadow-2xl" onClick={e => e.stopPropagation()}>
              <div className="mb-4 flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <p className="text-2xs font-bold text-slate-500">پیش‌نمایش سؤال #{it.id}</p>
                  <h2 className="mt-1 text-base font-black text-slate-900">{TYPE_LABELS[it.type] ?? it.type}</h2>
                </div>
                <button type="button" onClick={() => setPreviewId(null)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700">بستن</button>
              </div>
              <div className="space-y-4 text-sm">
                <div>
                  <p className="mb-1 text-2xs font-bold text-slate-500">صورت سؤال</p>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <QuestionRichText text={it.stem} media={pMedia} className="text-sm text-slate-900" />
                  </div>
                </div>
                {(it.options || []).length > 0 && (
                  <div>
                    <p className="mb-1 text-2xs font-bold text-slate-500">گزینه‌ها</p>
                    <div className="space-y-1.5">
                      {(it.options || []).map((o, idx) => {
                        const ok = o.isCorrect || correctLabels.includes(o.label);
                        return (
                          <div key={idx} className={`flex items-start gap-2 rounded-lg border px-3 py-2 ${ok ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200 bg-white'}`}>
                            <span className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-2xs font-black ${ok ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{o.label}</span>
                            <span className="min-w-0 flex-1">{o.body}</span>
                            {ok && <span className="text-2xs font-bold text-emerald-700">پاسخ صحیح</span>}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
                {correctLabels.length > 0 && (it.options || []).length === 0 && (
                  <div><p className="text-2xs font-bold text-slate-500">پاسخ/کلید</p><p className="mt-1 font-bold text-emerald-700">{correctLabels.join('، ')}</p></div>
                )}
                {it.explanation && (
                  <div>
                    <p className="mb-1 text-2xs font-bold text-slate-500">پاسخنامه/توضیح</p>
                    <div className="rounded-xl border border-slate-200 bg-white p-3 text-slate-700 whitespace-pre-wrap">{it.explanation}</div>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-2xs sm:grid-cols-3">
                  <div><span className="text-slate-500">بانک: </span><span className="font-bold text-slate-800">{bankTitle(it.bankId)}</span></div>
                  <div><span className="text-slate-500">درس: </span><span className="font-bold text-slate-800">{courseTitle(it.courseId)}</span></div>
                  <div><span className="text-slate-500">بارم: </span><span className="font-bold text-slate-800">{it.score}</span></div>
                  <div><span className="text-slate-500">سختی: </span><span className="font-bold text-slate-800">{it.difficulty ?? '—'}</span></div>
                  <div><span className="text-slate-500">وضعیت: </span><span className="font-bold text-slate-800">{STATUS_LABELS[it.status] ?? it.status}</span></div>
                  <div><span className="text-slate-500">دفعات استفاده: </span><span className="font-bold text-slate-800">{it.usageCount}</span></div>
                  <div className="sm:col-span-3"><span className="text-slate-500">برچسب: </span><span className="font-bold text-slate-800">{it.topicTags || '—'}</span></div>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button type="button" onClick={() => { setDraft(draftFrom(it)); setPreviewId(null); }} className="btn-primary !px-3 !py-2 !text-xs">ویرایش این سؤال</button>
                  <button type="button" onClick={() => { cloneAsNew(it); setPreviewId(null); }} className="rounded-lg border border-violet-300 bg-violet-50 px-3 py-2 text-xs font-bold text-violet-800">تکثیر</button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
