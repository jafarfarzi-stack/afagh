'use client';

// ════════════════════════════════════════════════════════════════════════
//  کتابخانهٔ مدل‌های فرمول شمارهٔ دانشجویی
//  (اقدام ۴ موج ۲ — فاز ۳: استخراج از AdmissionsClient؛ رفتار/مارک‌آپ ثابت)
// ════════════════════════════════════════════════════════════════════════
import { useState } from 'react';
import type { FormulaModelItem } from './types';

interface Props {
  models: FormulaModelItem[];
  /** فرمولِ فعالِ کادر بالا — پیش‌فرضِ افزودن مدل و راهنمای placeholder */
  formulaPattern: string;
  onUseFormula: (formula: string) => void;
  onAddModel: (title: string, formula: string, note: string) => Promise<boolean>;
  onDeleteModel: (id: number, title: string) => Promise<boolean>;
}

export default function FormulaModelLibrary({
  models,
  formulaPattern,
  onUseFormula,
  onAddModel,
  onDeleteModel,
}: Props) {
  const [modelTitle, setModelTitle] = useState<string>('');
  const [modelFormula, setModelFormula] = useState<string>('');
  const [modelNote, setModelNote] = useState<string>('');
  const [modelBusy, setModelBusy] = useState<boolean>(false);

  const handleAddModel = async () => {
    setModelBusy(true);
    const saved = await onAddModel(modelTitle, modelFormula.trim() || formulaPattern, modelNote);
    setModelBusy(false);
    if (!saved) return;
    setModelTitle('');
    setModelFormula('');
    setModelNote('');
  };

  return (
    <div className="card p-6 bg-white border border-slate-200 rounded-2xl space-y-4 shadow-sm">
      <div className="border-b pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-black text-slate-900"><span aria-hidden="true">📚</span> مدل‌های فرمول شمارهٔ دانشجویی</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            چند الگو بسازید و هنگام تعریف فرمول هر مقطع از بین آن‌ها انتخاب کنید.
            دکمهٔ «استفاده» فقط فرمول را در کادر بالا می‌گذارد — تا «ذخیره فرمول مقطع» را نزنید هیچ چیز عوض نمی‌شود.
          </p>
        </div>
        <span className="text-2xs text-slate-500">{models.length.toLocaleString('fa-IR')} مدل</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-right text-xs">
          <caption className="sr-only">مدل‌های فرمول شمارهٔ دانشجویی</caption>
          <thead className="bg-slate-50 text-slate-600">
            <tr>
              <th scope="col" className="p-2 font-bold w-8">#</th>
              <th scope="col" className="p-2 font-bold">عنوان</th>
              <th scope="col" className="p-2 font-bold">فرمول</th>
              <th scope="col" className="p-2 font-bold">توضیح</th>
              <th scope="col" className="p-2 font-bold w-32">عملیات</th>
            </tr>
          </thead>
          <tbody>
            {models.length === 0 && (
              <tr>
                <td colSpan={5} className="p-4 text-center text-slate-400">
                  هنوز مدلی ثبت نشده — از فرم پایین اضافه کنید.
                </td>
              </tr>
            )}
            {models.map((m, i) => (
              <tr key={m.id} className="border-t border-slate-100 hover:bg-slate-50">
                <th scope="row" className="p-2 font-normal text-slate-400 tabular-nums">{(i + 1).toLocaleString('fa-IR')}</th>
                <td className="p-2 font-bold text-slate-800">{m.title}</td>
                <td className="p-2 font-mono text-indigo-900" dir="ltr">{m.formula}</td>
                <td className="p-2 text-slate-500">{m.note || '—'}</td>
                <td className="p-2">
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => onUseFormula(m.formula)}
                      className="px-2 py-1 rounded-lg border border-indigo-300 bg-white text-3xs font-bold text-indigo-800 hover:bg-indigo-50"
                    >
                      استفاده
                    </button>
                    <button
                      type="button"
                      onClick={() => { void onDeleteModel(m.id, m.title); }}
                      className="px-2 py-1 rounded-lg border border-rose-300 bg-white text-3xs font-bold text-rose-700 hover:bg-rose-50"
                    >
                      حذف
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-12 gap-2 items-end border-t pt-3">
        <div className="col-span-12 sm:col-span-3 min-w-0">
          <label className="block text-3xs text-slate-500 mb-1">عنوان مدل *</label>
          <input
            type="text"
            value={modelTitle}
            onChange={e => setModelTitle(e.target.value)}
            placeholder="مثلاً سال + رشته + سریال"
            className="w-full p-2 text-xs rounded-lg border border-slate-300 bg-white"
          />
        </div>
        <div className="col-span-12 sm:col-span-4 min-w-0">
          <label className="block text-3xs text-slate-500 mb-1">فرمول *</label>
          <input
            type="text"
            value={modelFormula}
            onChange={e => setModelFormula(e.target.value)}
            placeholder={formulaPattern || '{Year:2}{MajorCode:3}{Seq:3}'}
            dir="ltr"
            className="w-full p-2 text-xs font-mono rounded-lg border border-slate-300 bg-white"
          />
        </div>
        <div className="col-span-12 sm:col-span-3 min-w-0">
          <label className="block text-3xs text-slate-500 mb-1">توضیح</label>
          <input
            type="text"
            value={modelNote}
            onChange={e => setModelNote(e.target.value)}
            placeholder="اختیاری"
            className="w-full p-2 text-xs rounded-lg border border-slate-300 bg-white"
          />
        </div>
        <button
          type="button"
          onClick={() => { void handleAddModel(); }}
          disabled={modelBusy || !modelTitle.trim() || (!modelFormula.trim() && !formulaPattern)}
          className="col-span-12 sm:col-span-2 px-3 py-2 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {modelBusy ? 'در حال ذخیره…' : '+ افزودن مدل'}
        </button>
      </div>
    </div>
  );
}
