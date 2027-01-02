'use client';

// ════════════════════════════════════════════════════════════════════════
//  تب ۲ پذیرش — فرمول‌ساز پویای شمارهٔ دانشجویی + پیش‌نمایش زنده + کتابخانهٔ مدل‌ها
//  (اقدام ۴ موج ۲ — فاز ۳: استخراج از AdmissionsClient؛ رفتار/مارک‌آپ ثابت)
// ════════════════════════════════════════════════════════════════════════
import { useEffect, useState } from 'react';
import { simulateStudentId, validateFormula, degreeCodeFor, FORMULA_TOKENS } from '@/lib/student-id-formula';
import type { DegreeLevelOption, FormulaItem, FormulaModelItem } from './types';
import FormulaModelLibrary from './FormulaModelLibrary';

interface Props {
  degreeLevels: DegreeLevelOption[];
  /** فرمول‌های ذخیره‌شدهٔ هر مقطع (از سرور) */
  formulas: FormulaItem[];
  models: FormulaModelItem[];
  onSaveFormula: (degreeLevelId: number, formula: string) => Promise<boolean>;
  onAddModel: (title: string, formula: string, note: string) => Promise<boolean>;
  onDeleteModel: (id: number, title: string) => Promise<boolean>;
}

export default function IdFormulaTab({
  degreeLevels,
  formulas,
  models,
  onSaveFormula,
  onAddModel,
  onDeleteModel,
}: Props) {
  // با تغییر مقطع، فرمولِ ذخیره‌شدهٔ همان مقطع بارگذاری می‌شود تا آنچه
  // می‌بینید همان چیزی باشد که ذخیره شده — نه یک الگوی نمونه در کد.
  const [selectedDegreeId, setSelectedDegreeId] = useState<number>(degreeLevels[0]?.id || 1);
  // فرمولِ ذخیره‌شدهٔ همان مقطع — نه یک الگوی از پیش‌تعیین‌شده در کد.
  const [formulaPattern, setFormulaPattern] = useState<string>(
    formulas.find((f: FormulaItem) => f.degreeLevelId === (degreeLevels[0]?.id || 1))?.formula ?? '',
  );
  const [simYear, setSimYear] = useState<number>(1405);
  const [simMajorCode, setSimMajorCode] = useState<string>('412');
  const [simSeq, setSimSeq] = useState<number>(15);

  // فرمول‌ساز: انتخاب متغیر + تعداد رقم + مقدار ثابت (همان الگوی ساما)
  const [tokenKey, setTokenKey] = useState<string>('Seq');
  const [tokenWidth, setTokenWidth] = useState<number>(3);
  const [constText, setConstText] = useState<string>('');

  // بارگذاری فرمولِ ذخیره‌شدهٔ مقطع انتخاب‌شده (یا خالی، اگر تعریف نشده)
  useEffect(() => {
    const saved = formulas.find((f: FormulaItem) => f.degreeLevelId === selectedDegreeId);
    setFormulaPattern(saved?.formula ?? '');
  }, [selectedDegreeId, formulas]);

  // شبیه‌سازی زنده فرمول — با همان موتور سرور، پس هر عرضی که بنویسید
  // (۲، ۳، ۴، …) دقیقاً همان‌طور رندر می‌شود که در تولید واقعی می‌شود.
  const selectedDegree = degreeLevels.find(d => d.id === selectedDegreeId);
  const simResult = simulateStudentId(formulaPattern, {
    entryYear: simYear,
    degreeCode: degreeCodeFor(selectedDegree?.code),
    majorCode: simMajorCode,
    seq: simSeq,
  });
  const simStudentId = simResult.result;
  const formulaErrors = [...validateFormula(formulaPattern), ...simResult.errors];

  return (
    <>
      <div className="card p-6 bg-white border border-slate-200 rounded-2xl space-y-6 shadow-sm">
        <div className="border-b pb-4">
          <h2 className="text-base font-black text-slate-900">

            <span aria-hidden="true">🔢</span> موتور فرمول‌ساز پویای شماره دانشجویی (Dynamic Student ID Generator)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            تعریف الگو و فرمت شناسه یکتای دانشجو بدون هاردکد کردن در سیستم بر اساس متغیر‌های استاندارد
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* ستون چپ: تنظیمات فرمول */}
          <div className="space-y-4">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-slate-700">مقطع تحصیلی:</label>
              <select
                value={selectedDegreeId}
                onChange={e => setSelectedDegreeId(Number(e.target.value))}
                className="w-full p-2.5 text-xs rounded-xl border border-slate-300 bg-slate-50 focus:bg-white"
              >
                {degreeLevels.map(dl => (
                  <option key={dl.id} value={dl.id}>
                    {dl.title} ({dl.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">الگوی فرمول (آزاد — هر عرضی که بخواهید):</label>

              {/* مقدار ثابت — مثل «4051» یا جداکننده */}
              <div className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-8 min-w-0">
                  <label className="block text-3xs text-slate-500 mb-1">مقدار ثابت</label>
                  <input
                    type="text"
                    value={constText}
                    onChange={e => setConstText(e.target.value)}
                    placeholder="مثلاً 4051"
                    dir="ltr"
                    className="w-full p-2 text-xs font-mono rounded-lg border border-slate-300 bg-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => { if (constText) { setFormulaPattern(v => v + constText); setConstText(''); } }}
                  className="col-span-4 px-3 py-2 rounded-lg border border-indigo-300 bg-white text-xs font-bold text-indigo-800 hover:bg-indigo-50"
                >
                  + افزودن ثابت
                </button>
              </div>

              {/* متغیر + تعداد رقم */}
              <div className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-6 min-w-0">
                  <label className="block text-3xs text-slate-500 mb-1">متغیر</label>
                  <select
                    value={tokenKey}
                    onChange={e => {
                      const k = e.target.value;
                      setTokenKey(k);
                      const d = FORMULA_TOKENS.find(t => t.key === k);
                      setTokenWidth(d?.key === 'Seq' ? 3 : d?.key === 'Year' ? 2 : d?.key === 'DegreeCode' ? 1 : 3);
                    }}
                    className="w-full p-2 text-xs rounded-lg border border-slate-300 bg-white"
                  >
                    {FORMULA_TOKENS.map(t => (
                      <option key={t.key} value={t.key}>{t.label}</option>
                    ))}
                  </select>
                </div>
                <div className="col-span-3 min-w-0">
                  <label className="block text-3xs text-slate-500 mb-1">تعداد رقم</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={tokenWidth}
                    onChange={e => setTokenWidth(Math.max(1, Math.min(12, Number(e.target.value) || 1)))}
                    className="w-full p-2 text-xs font-mono rounded-lg border border-slate-300 bg-white"
                    dir="ltr"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setFormulaPattern(v => v + `{${tokenKey}:${tokenWidth}}`)}
                  className="col-span-3 px-3 py-2 rounded-lg border border-indigo-300 bg-white text-xs font-bold text-indigo-800 hover:bg-indigo-50"
                >
                  + افزودن
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setFormulaPattern(v => v.replace(/\{[^}]*\}$|[^\s{}]+$/, ''))}
                  className="px-2 py-1 rounded-lg border border-slate-300 bg-white text-2xs font-bold text-slate-600 hover:bg-slate-50"
                >

                  <span aria-hidden="true">↩</span> حذف آخرین بخش
                </button>
                <button
                  type="button"
                  onClick={() => setFormulaPattern('')}
                  className="px-2 py-1 rounded-lg border border-rose-300 bg-white text-2xs font-bold text-rose-700 hover:bg-rose-50"
                >
                  پاک‌کردن همه
                </button>
              </div>

              <input
                type="text"
                value={formulaPattern}
                onChange={e => setFormulaPattern(e.target.value)}
                placeholder="{Year:2}{MajorCode:3}{Seq:3}"
                className="w-full p-2.5 text-xs font-mono font-bold rounded-xl border border-indigo-300 bg-indigo-50/50 dark:border-indigo-700 dark:bg-indigo-950 dark:text-indigo-100"
                dir="ltr"
              />
              <p className="text-3xs text-slate-400 mt-1">
                متغیر‌های مجاز: {FORMULA_TOKENS.map(t => t.key).join(' · ')} — شکل هر کدام <code className="bg-slate-100 p-0.5 rounded">{'{نام:تعداد‌رقم}'}</code>
              </p>
              {formulaErrors.length > 0 && (
                <ul className="text-2xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2 space-y-0.5">
                  {formulaErrors.map((e, i) => <li key={i}>• {e}</li>)}
                </ul>
              )}
            </div>

            <button
              onClick={() => { void onSaveFormula(selectedDegreeId, formulaPattern); }}
              disabled={formulaErrors.length > 0}
              className="px-5 py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-40 disabled:cursor-not-allowed text-white font-extrabold text-xs shadow transition"
            >

              <span aria-hidden="true">💾</span> ذخیره فرمول مقطع
            </button>
          </div>

          {/* ستون راست: شبیه‌ساز زنده خروجی فرمول */}
          <div className="p-5 rounded-2xl bg-slate-900 text-white space-y-4 border border-slate-800">
            <h3 className="text-xs font-black text-amber-400">پیش‌نمایش خروجی زنده (Live Preview)</h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <div>
                <span className="text-3xs text-slate-400 block">سال ورود:</span>
                <input
                  type="number"
                  value={simYear}
                  onChange={e => setSimYear(Number(e.target.value))}
                  className="w-full p-1.5 rounded bg-slate-800 border border-slate-600 text-xs font-mono text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400/60"
                />
              </div>
              <div>
                <span className="text-3xs text-slate-400 block">کد رشته (۳ رقم):</span>
                <input
                  type="text"
                  value={simMajorCode}
                  onChange={e => setSimMajorCode(e.target.value)}
                  className="w-full p-1.5 rounded bg-slate-800 border border-slate-600 text-xs font-mono text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400/60"
                />
              </div>
              <div>
                <span className="text-3xs text-slate-400 block">شماره سریال:</span>
                <input
                  type="number"
                  value={simSeq}
                  onChange={e => setSimSeq(Number(e.target.value))}
                  className="w-full p-1.5 rounded bg-slate-800 border border-slate-600 text-xs font-mono text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400/60"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800 text-center space-y-1">
              <span className="text-2xs text-slate-400">شماره دانشجویی تولیدشده:</span>
              <p className="text-3xl font-black font-mono tracking-widest text-emerald-400" dir="ltr">
                {simStudentId}
              </p>
              <p className="text-3xs text-slate-400 mt-1">طول شناسه: {simStudentId.length} رقم یکتا</p>
            </div>
          </div>
        </div>
      </div>

      <FormulaModelLibrary
        models={models}
        formulaPattern={formulaPattern}
        onUseFormula={setFormulaPattern}
        onAddModel={onAddModel}
        onDeleteModel={onDeleteModel}
      />
    </>
  );
}
