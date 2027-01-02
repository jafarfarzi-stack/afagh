'use client';

import { useState } from 'react';
import Modal from '@/components/ui/Modal';

export type ImportRow = {
  line: number; sheet: string; ok: boolean; errors: string[]; type: string | null; stem: string;
};
export type ImportUnresolved = { line: number; message: string };
export type ImportPreview = {
  ok: boolean; error?: string; total?: number; okCount?: number; errorCount?: number;
  inserted?: number; addedToExam?: number; sheetNames?: string[];
  rows?: ImportRow[];
  unresolved?: ImportUnresolved[];
};

/** مودال بارگذاری گروهی سؤال از اکسل/CSV/XML برای سازندهٔ آزمون. */
export default function ExamBulkImportModal({
  examId, onClose, onOpenStudio, onToast, onImported,
}: {
  examId: number;
  onClose: () => void;
  onOpenStudio: () => void;
  onToast: (msg: string) => void;
  onImported: () => void;
}) {
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importAllSheets, setImportAllSheets] = useState(true);
  const [importSelectedSheet, setImportSelectedSheet] = useState('');

  const doBulkImport = async (mode: 'preview' | 'commit') => {
    if (!importFile) { onToast('اول فایل اکسل یا CSV را انتخاب کنید.'); return; }
    setImportBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', importFile);
      fd.append('mode', mode);
      fd.append('examId', String(examId));
      fd.append('status', 'DRAFT');
      fd.append('allSheets', importAllSheets ? '1' : '0');
      if (!importAllSheets && importSelectedSheet) fd.append('sheet', importSelectedSheet);
      const res = await fetch('/api/admin/question-bank/import', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setImportPreview({
          ok: false, error: data.error ?? 'واردسازی ناموفق بود.',
          rows: (data.rows ?? []).map((r: { line: number; sheet?: string; errors: string[]; stem?: string }) => ({
            line: r.line, sheet: r.sheet ?? '', ok: false, errors: r.errors ?? [], type: null, stem: r.stem ?? '',
          })),
          unresolved: data.unresolved ?? [],
        });
        return;
      }
      if (mode === 'preview') {
        setImportPreview({
          ok: true, total: data.total, okCount: data.okCount, errorCount: data.errorCount, sheetNames: data.sheetNames,
          rows: (data.rows ?? []).map((r: { line: number; sheet: string; ok: boolean; errors: string[]; type: string | null; stem: string }) => ({
            line: r.line, sheet: r.sheet, ok: r.ok, errors: r.errors ?? [], type: r.type ?? null, stem: r.stem ?? '',
          })),
          unresolved: [],
        });
      } else {
        setImportPreview({ ok: true, inserted: data.inserted, addedToExam: data.addedToExam });
        onToast(`${data.addedToExam ?? 0} سؤال به آزمون اضافه شد.`);
        onImported();
      }
    } catch (e) {
      setImportPreview({ ok: false, error: e instanceof Error ? e.message : 'خطا در واردسازی.' });
    } finally {
      setImportBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="بارگذاری گروهی سؤال" size="lg" dismissable={false}>
      <p className="text-2xs leading-5 text-slate-600">
        فایل اکسل/CSV را با همان قالب بانک سؤال بارگذاری کنید (هر نوع سؤال یک شیت جدا، شامل تشریحی) یا XML مودل را مستقیم بدهید تا خودکار تبدیل شود. سؤال‌ها به درسِ همین آزمون تعلق می‌گیرند،
        به‌صورت پیش‌نویس در بانک ذخیره و مستقیم به آزمون هم اضافه می‌شوند.
        <a href="/api/admin/question-bank/template" className="mr-1 font-bold text-sky-700 underline">دانلود قالب</a>
      </p>
      <button type="button" onClick={onOpenStudio}
        className="mt-2 rounded-lg bg-emerald-700 px-3 py-1.5 text-2xs font-bold text-white hover:bg-emerald-800">
        ✏️ یا مستقیم در «موتور طرح سؤال» سؤال بسازید
      </button>
      <input type="file" accept=".xlsx,.xlsm,.csv,.txt,.xml"
        onChange={e => { setImportFile(e.target.files?.[0] ?? null); setImportPreview(null); }}
        className="mt-3 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs" />
      <div className="mt-2 flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-2 text-2xs">
        <label className="flex items-center gap-2 font-bold text-slate-700">
          <input type="checkbox" checked={importAllSheets}
            onChange={e => { setImportAllSheets(e.target.checked); setImportPreview(null); }}
            className="h-3.5 w-3.5 accent-sky-700" />
          بررسی خودکار همهٔ شیت‌ها (همهٔ سؤال‌ها)
        </label>
        {!importAllSheets && (
          <label className="flex items-center gap-2 font-bold text-slate-600">
            فقط شیت/نوع:
            <select value={importSelectedSheet}
              onChange={e => { setImportSelectedSheet(e.target.value); setImportPreview(null); }}
              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs">
              <option value="">شیت نخست (پیش‌فرض)</option>
              {(importPreview?.sheetNames ?? []).map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        )}
      </div>
      <div className="mt-3 flex gap-2">
        <button onClick={() => doBulkImport('preview')} disabled={importBusy || !importFile}
          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold disabled:opacity-50">پیش‌نمایش</button>
        <button onClick={() => doBulkImport('commit')} disabled={importBusy || !importFile}
          className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">ثبت و افزودن به آزمون</button>
      </div>
      {importPreview && (
        <div className="mt-3 space-y-2">
          <div className={`rounded-lg p-2 text-xs ${importPreview.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>
            {importPreview.ok
              ? importPreview.inserted != null
                ? `ثبت شد: ${importPreview.inserted} سؤالِ نو · ${importPreview.addedToExam ?? 0} سؤال به آزمون اضافه شد.`
                : `پیش‌نمایش: ${importPreview.total} سطر · سالم ${importPreview.okCount} · خطادار ${importPreview.errorCount}`
              : importPreview.error}
          </div>
          {((importPreview.rows ?? []).length > 0 || (importPreview.unresolved ?? []).length > 0) && (
            <div className="max-h-56 overflow-auto rounded-lg border border-slate-200">
              <table className="w-full text-right text-2xs">
                <caption className="sr-only">جزئیات سطرهای واردسازی</caption>
                <thead className="sticky top-0 bg-slate-100 text-slate-600">
                  <tr>
                    <th scope="col" className="p-1.5">سطر</th>
                    <th scope="col" className="p-1.5">وضعیت</th>
                    <th scope="col" className="p-1.5">صورت سؤال</th>
                    <th scope="col" className="p-1.5">مشکل</th>
                  </tr>
                </thead>
                <tbody>
                  {(importPreview.rows ?? []).map(r => (
                    <tr key={`${r.sheet}:${r.line}`} className="border-b border-slate-100">
                      <td className="p-1.5 text-slate-500">{r.sheet}:{r.line}</td>
                      <td className={`p-1.5 font-bold ${r.ok ? 'text-emerald-700' : 'text-rose-700'}`}>{r.ok ? 'سالم' : 'خطا'}</td>
                      <td className="max-w-[240px] truncate p-1.5">{r.stem}</td>
                      <td className="p-1.5 text-rose-700">{r.errors.join(' · ')}</td>
                    </tr>
                  ))}
                  {(importPreview.unresolved ?? []).map((u, i) => (
                    <tr key={`unresolved-${u.line}-${i}`} className="border-b border-slate-100 bg-rose-50">
                      <td className="p-1.5 text-slate-500">سطر {u.line}</td>
                      <td className="p-1.5 font-bold text-rose-700">ارجاع ناشناخته</td>
                      <td className="p-1.5">—</td>
                      <td className="p-1.5 text-rose-700">{u.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
