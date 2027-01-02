'use client';

import type { Dispatch, SetStateAction } from 'react';
import { ClientTh, useClientTable } from '@/components/DataTable';
import { bestSuggestion } from '@/lib/sanjesh/major-suggest';
import { maskNationalCode } from '@/lib/pii-mask';
import { STAGING_COLS, degreeTitleOf } from './columns';
import type { MajorOption, SanjeshMappingItem, StagingItem } from './types';

/** جدول رکوردهای در صف Staging با پیشنهاد هوشمند نگاشت رشته. */
export default function StagingGrid({
  stagingTable, stagingList, mappingsList, mapSel, setMapSel, onMapMajor, majorsFor,
}: {
  stagingTable: ReturnType<typeof useClientTable<StagingItem>>;
  stagingList: StagingItem[];
  mappingsList: SanjeshMappingItem[];
  mapSel: Record<string, string>;
  setMapSel: Dispatch<SetStateAction<Record<string, string>>>;
  onMapMajor: (code: string, majorId: string) => void | Promise<void>;
  majorsFor: (degreeTitle: string) => MajorOption[];
}) {
  return (
 <div className="card overflow-x-auto bg-white border border-slate-200 rounded-2xl shadow-sm">
 <div className="p-4 border-b border-slate-100 flex items-center justify-between">
 <h3 className="text-xs font-black text-slate-800">
 جدول رکورد‌های پردازش‌شده در صف بازبینی (Admissions Staging Grid)
 </h3>
 <span className="text-xs text-slate-400 font-mono">{stagingTable.visible.length} از {stagingList.length} رکورد</span>
 </div>

 <table className="w-full table-fixed text-right text-xs rt rt--scroll">
 <caption className="sr-only">رکوردهای در صف ورود موقت</caption>
 <colgroup>
 <col style={{ width: 130 }} />
 <col style={{ width: 110 }} />
 <col style={{ width: 180 }} />
 <col style={{ width: 110 }} />
 <col style={{ width: 90 }} />
 <col style={{ width: 90 }} />
 <col style={{ width: 90 }} />
 <col />
 <col style={{ width: 120 }} />
 <col style={{ width: 90 }} />
 <col style={{ width: 130 }} />
 </colgroup>
 <thead>
 <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-extrabold">
 {STAGING_COLS.map(c => (
 <ClientTh
 key={c.key}
 col={c}
 sortKey={stagingTable.sortKey}
 sortDir={stagingTable.sortDir}
 filter={stagingTable.filters[c.key] ?? ''}
 onSort={() => stagingTable.toggleSort(c.key)}
 onFilter={v => stagingTable.setFilter(c.key, v)}
 />
 ))}
 </tr>
 </thead>
 <tbody>
 {stagingTable.visible.length === 0 && (
 <tr>
 <td colSpan={11} className="p-8 text-center text-slate-400">
 هیچ رکوردی در صف Staging موجود نیست. بر روی «پردازش و تطبیق خودکار» کلیک کنید.
 </td>
 </tr>
 )}
 {stagingTable.visible.map(st => {
 const isResolved = st.status === 'RESOLVED' || st.status === 'IMPORTED' || st.status === 'NUMBER_ASSIGNED';
 const isPending = st.status === 'PENDING_MAPPING';

 return (
 <tr key={st.id} className="border-b border-slate-100 hover:bg-slate-50 transition">
 <th scope="row" className="p-3 font-mono font-bold text-slate-800" dir="ltr" title="کد ملی ماسک شده">{maskNationalCode(st.nationalCode)}</th>
 <td className="p-3 font-semibold text-slate-900">{st.fullName}</td>
 <td className="p-3 font-mono text-indigo-900 font-bold">{st.rawSanjeshData?.sanjeshCode || ''}</td>
 <td className="p-3 text-slate-600 font-mono">{st.rawSanjeshData?.examType || ''}</td>
 <td className="p-3 text-slate-600">{degreeTitleOf(st) || '—'}</td>
 <td className="p-3 text-slate-600">{st.rawSanjeshData?.majorGroup || ''}</td>
 <td className="p-3">
 {isResolved ? (
 <span className="font-bold text-emerald-800">{st.mappedMajorName || '—'}</span>
 ) : (() => {
 // «پیشنهاد هوشمند» — فقط پیشنهاد؛ تا کارشناس کلیک نکند
 // هیچ نگاشتی نوشته نمی‌شود.
 const rowCode = (st.rawSanjeshData?.sanjeshCode ?? '').trim();
 const rowTitle = st.rawSanjeshData?.majorTitle || st.rawSanjeshData?.majorGroup || '';
 const candidates = majorsFor(degreeTitleOf(st));
 const sug = rowTitle ? bestSuggestion(rowTitle, candidates, 0.55) : null;
 // اگر برای این کد از قبل نگاشتی ثبت شده، همان را نشان بده
 // (وگرنه کاربر فکر می‌کند نگاشتش گم شده).
 const known = mappingsList.find(m => m.sanjeshCode === rowCode);
 const selValue = mapSel[rowCode] ?? (known?.internalMajorId ? String(known.internalMajorId) : '');
 return (
 <div className="flex flex-col gap-1">
 <select
 value={selValue}
 onChange={e => {
  const v = e.target.value;
  const code = (st.rawSanjeshData?.sanjeshCode ?? '').trim();
  if (!code) return;
  setMapSel(p => ({ ...p, [code]: v }));
  if (v) void onMapMajor(code, v);
 }}
 className="w-full rounded-lg border border-red-200 bg-red-50 px-1.5 py-1 text-3xs min-w-0"
 >
 <option value="">⚠️ انتخاب رشته…</option>
 {candidates.map(m => (
  <option key={m.id} value={m.id}>
  {m.name}{m.majorCode ? ` (${m.majorCode})` : ''}
  </option>
 ))}
 </select>
 {sug && rowCode && (
 <button
  type="button"
  onClick={() => {
  setMapSel(p => ({ ...p, [rowCode]: String(sug.major.id) }));
  void onMapMajor(rowCode, String(sug.major.id));
  }}
  title={`از نام رشتهٔ سنجش «${rowTitle}» حدس زده شد`}
  className="text-right text-3xs font-bold text-amber-800 bg-amber-50 border border-amber-300 rounded-lg px-1.5 py-1 hover:bg-amber-100"
 >
  
  <span aria-hidden="true">🪄</span> پیشنهاد: {sug.major.name} ({sug.percent.toLocaleString('fa-IR')}٪)
 </button>
 )}
 {!rowCode && (
 <span className="text-3xs text-slate-400">
  کد رشتهٔ سنجش در این ردیف نیست — فایل را دوباره پردازش کنید.
 </span>
 )}
 </div>
 );
 })()}
 </td>
 <td className="p-3 text-slate-600">{st.rawSanjeshData?.quota || st.quotaType || 'سهمیه عادی'}</td>
 <td className="p-3 text-slate-600 font-mono">{st.rawSanjeshData?.universityCode || ''}</td>
 <td className="p-3">
 <span
 className={`px-2.5 py-0.5 rounded-full text-3xs font-bold ${
 st.status === 'IMPORTED'
 ? 'bg-emerald-100 text-emerald-900 border border-emerald-300 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
 : isResolved
 ? 'bg-sky-100 text-sky-900 border border-sky-300 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-200'
 : 'bg-red-100 text-red-900 border border-red-300 dark:border-red-800 dark:bg-red-950 dark:text-red-200'
 }`}
 >
 {st.status === 'IMPORTED' ? '✓ ثبت‌نام قطعی شد' : st.status === 'NUMBER_ASSIGNED' ? <><span aria-hidden="true">{"🔢"}</span>{" شماره صادر شد"}</> : isResolved ? 'آماده ثبت‌نام' : 'نیازمند نگاشت'}
 </span>
 </td>
 </tr>
 );
 })}
 </tbody>
 </table>
 </div>
  );
}
