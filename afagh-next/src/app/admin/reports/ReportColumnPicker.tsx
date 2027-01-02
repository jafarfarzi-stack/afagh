'use client';

import { faIncludes } from '@/lib/persian-search';
import { faNum } from '@/lib/report-format';
import { extraColumnsFor } from './report-extra-columns';
import type { ReportColumn } from './report-helpers';
import { REPORT_COLS_LS_PREFIX } from './report-column-utils';

/** پنل انتخاب ستون‌های خروجی (جدول، چاپ و Excel) و ستون‌های اضافی هر گزارش. */
export default function ReportColumnPicker({
  colPanelOpen, setColPanelOpen, colQuery, setColQuery, kind,
  hiddenEffective, shownColumns, selectableColumns, resCols,
  setHiddenCols, setColumnsHidden, setInfoMsg, extraCols, setExtraColumn, onRun,
}: {
  colPanelOpen: boolean;
  setColPanelOpen: React.Dispatch<React.SetStateAction<boolean>>;
  colQuery: string;
  setColQuery: (v: string) => void;
  kind: string;
  hiddenEffective: Set<string>;
  shownColumns: ReportColumn[];
  selectableColumns: ReportColumn[];
  resCols: ReportColumn[];
  setHiddenCols: (v: Set<string>) => void;
  setColumnsHidden: (keys: string[], hidden: boolean) => void;
  setInfoMsg: (v: string) => void;
  extraCols: string[];
  setExtraColumn: (key: string, on: boolean) => void;
  onRun: () => void;
}) {
  return (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setColPanelOpen(v => !v)}
                  aria-expanded={colPanelOpen}
                  title="انتخاب ستون‌های خروجی (جدول، چاپ و Excel) — برای هر گزارش ذخیره می‌شود"
                  className={`px-3 py-1.5 rounded border-2 text-xs font-bold transition-colors ${hiddenEffective.size
                    ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                    : 'border-slate-300 bg-white text-slate-700 hover:border-indigo-300'}`}
                >
                  
                  <span aria-hidden="true">🧩</span> ستون‌ها{hiddenEffective.size ? ` (${faNum(shownColumns.length)}/${faNum(selectableColumns.length)})` : ''}
                </button>
                {colPanelOpen && (
                  <>
                    <div className="fixed inset-0 z-20" onClick={() => setColPanelOpen(false)} aria-hidden="true" />
                    <div className="absolute left-0 top-full z-30 mt-1 w-72 rounded-xl border border-slate-300 bg-white p-2.5 text-xs shadow-xl">
                      <p className="mb-1 font-extrabold text-slate-700">ستون‌های خروجی این گزارش</p>
                      <p className="mb-1.5 text-2xs text-slate-500">
                        تیک‌ها روی جدول، چاپ و فایل Excel اعمال می‌شود و برای همین گزارش ذخیره می‌ماند.
                      </p>
                      <input
                        value={colQuery}
                        onChange={e => setColQuery(e.target.value)}
                        placeholder="جست‌وجوی ستون…"
                        className="w-full rounded border border-slate-300 bg-slate-50 px-2 py-1 text-xs"
                      />
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setHiddenCols(new Set());
                            try { window.localStorage.setItem(REPORT_COLS_LS_PREFIX + kind, '[]'); } catch { /* ignore */ }
                          }}
                          className="rounded bg-slate-100 px-2 py-1 text-2xs font-bold text-slate-700 hover:bg-slate-200"
                        >
                          همه
                        </button>
                        <button
                          type="button"
                          disabled={shownColumns.length <= 1}
                          onClick={() => {
                            // فقط اولین ستونِ قابل نمایش؛ حداقل یک ستون باید بماند
                            const keep = selectableColumns[0]?.key;
                            if (!keep) return;
                            const hide = selectableColumns.filter(c => c.key !== keep).flatMap(c =>
                              c.pair ? resCols.filter(x => x.pair === c.pair).map(x => x.key) : [c.key]);
                            setColumnsHidden(hide, true);
                          }}
                          className="rounded bg-slate-100 px-2 py-1 text-2xs font-bold text-slate-700 hover:bg-slate-200 disabled:opacity-40"
                        >
                          فقط ستون اول
                        </button>
                        <span className="ms-auto text-2xs font-bold text-slate-500">
                          {faNum(shownColumns.length)} از {faNum(selectableColumns.length)}
                        </span>
                      </div>
                      <div className="mt-1.5 max-h-64 overflow-auto rounded border border-slate-200">
                        {selectableColumns
                          .filter(c => !colQuery.trim() || faIncludes(c.title, colQuery))
                          .map(c => {
                            const pairKeys = c.pair ? resCols.filter(x => x.pair === c.pair).map(x => x.key) : [c.key];
                            const on = pairKeys.some(k => !hiddenEffective.has(k));
                            return (
                              <label key={c.key} className="flex cursor-pointer items-center gap-2 border-b border-slate-100 px-2 py-1.5 last:border-b-0 hover:bg-slate-50">
                                <input
                                  type="checkbox"
                                  checked={on}
                                  onChange={e => {
                                    // حداقل یک ستونِ نمایش‌داده‌شده باقی بماند
                                    if (!e.target.checked && shownColumns.length <= pairKeys.filter(k => !hiddenEffective.has(k)).length) {
                                      setInfoMsg('دست‌کم یک ستون باید در خروجی بماند.');
                                      setTimeout(() => setInfoMsg(''), 4000);
                                      return;
                                    }
                                    setColumnsHidden(pairKeys, !e.target.checked);
                                  }}
                                />
                                <span className="font-medium text-slate-800">{c.title}</span>
                                {c.pair && <span className="ms-auto text-2xs text-slate-400">دوخطی</span>}
                              </label>
                            );
                          })}
                        {!selectableColumns.some(c => !colQuery.trim() || faIncludes(c.title, colQuery)) && (
                          <p className="p-3 text-center text-2xs text-slate-400">ستونی با این نام پیدا نشد.</p>
                        )}
                      </div>
                      {(() => {
                        const defs = extraColumnsFor(kind);
                        if (!defs.length) return null;
                        const groups: { name: string; items: typeof defs }[] = [];
                        for (const d of defs) {
                          const g = groups.find(x => x.name === d.group);
                          if (g) g.items.push(d);
                          else groups.push({ name: d.group, items: [d] });
                        }
                        return (
                          <div className="mt-2 border-t border-slate-200 pt-2">
                            <p className="flex items-center gap-1.5 text-2xs font-extrabold text-slate-700">
                              
                              <span aria-hidden="true">➕</span> ستون‌های بیشترِ این گزارش
                              {extraCols.length > 0 && (
                                <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-2xs font-bold text-indigo-800">
                                  {faNum(extraCols.length)} انتخاب‌شده
                                </span>
                              )}
                            </p>
                            <p className="mb-1 text-2xs leading-5 text-slate-500">
                              از جدول‌های مختلف (مشخصات هویتی، تحصیلی، سهمیه، رشته و دانشکده) به خروجی اضافه می‌شود.
                              چون داده از سرور خوانده می‌شود، پس از انتخاب «اجرای گزارش» را بزنید.
                            </p>
                            <div className="max-h-56 overflow-auto rounded border border-slate-200">
                              {groups.map(g => (
                                <div key={g.name}>
                                  <p className="sticky top-0 bg-slate-100 px-2 py-1 text-2xs font-extrabold text-slate-600">{g.name}</p>
                                  {g.items.map(x => {
                                    const selected = extraCols.includes(x.key);
                                    /* اگر همین حالا در جدول هست و به‌عنوان «ستون بیشتر» انتخاب
                                       نشده، چک‌باکس غیرفعال می‌شود تا کاربر گیج نشود. */
                                    const present = resCols.some(c => c.key === x.key);
                                    return (
                                      <label key={x.key} className={`flex items-center gap-2 border-b border-slate-100 px-2 py-1.5 last:border-b-0 ${present && !selected ? 'opacity-60' : 'cursor-pointer hover:bg-slate-50'}`}>
                                        <input
                                          type="checkbox"
                                          checked={selected}
                                          disabled={present && !selected}
                                          onChange={e => setExtraColumn(x.key, e.target.checked)}
                                        />
                                        <span className="font-medium text-slate-800">{x.title}</span>
                                        {present && <span className="ms-auto text-2xs text-slate-400">در گزارش هست</span>}
                                      </label>
                                    );
                                  })}
                                </div>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() => { setColPanelOpen(false); onRun(); }}
                              className="mt-2 w-full rounded-lg bg-indigo-700 px-2 py-1.5 text-2xs font-bold text-white hover:bg-indigo-800"
                            >
                              ↻ اجرای گزارش با ستون‌های انتخابی
                            </button>
                          </div>
                        );
                      })()}
                    </div>
                  </>
                )}
              </div>
  );
}
