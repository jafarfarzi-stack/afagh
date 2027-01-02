'use client';

// ════════════════════════════════════════════════════════════════════════
//  تب ۴ پذیرش — شبیه‌ساز و تست زندهٔ اتصال به ایرانداک + لاگ ممیزی API
//  (اقدام ۴ موج ۲ — فاز ۳: استخراج از AdmissionsClient؛ رفتار/مارک‌آپ ثابت)
// ════════════════════════════════════════════════════════════════════════
import type { Dispatch, SetStateAction } from 'react';
import type { ApiAuditItem } from './types';

export interface IrandocForm {
  nationalCode: string;
  trackingCode: string;
  thesisTitle: string;
  threshold: number;
}

export interface IrandocResult {
  decision: 'AUTO_APPROVE' | string;
  durationMs: number;
  similarityPercentage: number;
  maxAllowedThreshold: number;
  message: string;
}

interface Props {
  form: IrandocForm;
  setForm: Dispatch<SetStateAction<IrandocForm>>;
  result: IrandocResult | null;
  testing: boolean;
  onTest: () => void;
  apiLogs: ApiAuditItem[];
}

export default function IrandocTestTab({ form, setForm, result, testing, onTest, apiLogs }: Props) {
  return (
    <div className="space-y-6">
      <div className="card p-6 bg-white border border-slate-200 rounded-2xl space-y-4 shadow-sm">
        <div className="border-b pb-3">
          <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
            <span><span aria-hidden="true">🔍</span> شبیه‌ساز فراخوانی وب‌سرویس همانندجویی ایرانداک (Irandoc Plagiarism Service Task)</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            تست زنده اتصال به API ایرانداک، محاسبه درصد مشابهت متون پایان‌نامه و تصمیم‌گیری خودکار گردش کار
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2 space-y-1">
            <label className="block text-xs font-bold text-slate-700">عنوان پایان‌نامه:</label>
            <input
              type="text"
              value={form.thesisTitle}
              onChange={e => setForm({ ...form, thesisTitle: e.target.value })}
              className="w-full p-2.5 text-xs rounded-xl border border-slate-300 bg-slate-50"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700">سقف مجاز مشابهت (درصد):</label>
            <input
              type="number"
              value={form.threshold}
              onChange={e => setForm({ ...form, threshold: Number(e.target.value) })}
              className="w-full p-2.5 text-xs font-mono font-bold rounded-xl border border-slate-300 bg-slate-50"
            />
          </div>
        </div>

        <button
          onClick={onTest}
          disabled={testing}
          className="px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-extrabold text-xs shadow transition disabled:opacity-50"
        >
          {testing ? 'در حال ارسال ریکوئست به ایرانداک...' : <><span aria-hidden="true">{"⚡"}</span>{" اجرای استعلام زنده و ارزیابی شرط"}</>}
        </button>
      </div>

      {/* نتیجه استعلام ایرانداک */}
      {result && (
        <div
          className={`card p-6 rounded-2xl border-2 space-y-4 animate-scaleUp ${
            result.decision === 'AUTO_APPROVE'
              ? 'bg-emerald-50/80 border-emerald-400 text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200'
              : 'bg-red-50/80 border-red-400 text-red-950 dark:border-red-700 dark:bg-red-950 dark:text-red-200'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="font-black text-sm">
              {result.decision === 'AUTO_APPROVE' ? '✓ تایید خودکار و صدور مجوز' : <><span aria-hidden="true">{"⚠️"}</span>{" رد درخواست / نیاز به اصلاح متن"}</>}
            </span>
            <span className="text-xs font-mono font-bold px-3 py-1 rounded-full bg-white border">
              زمان پاسخگویی: {result.durationMs}ms
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-300/50 text-xs">
            <div>
              <span className="text-slate-500 block">درصد مشابهت کشف‌شده:</span>
              <p className="text-2xl font-black font-mono mt-1">
                {result.similarityPercentage}٪
              </p>
            </div>
            <div>
              <span className="text-slate-500 block">سقف مجاز تحصیلات تکمیلی:</span>
              <p className="text-2xl font-black font-mono mt-1">
                {result.maxAllowedThreshold}٪
              </p>
            </div>
            <div>
              <span className="text-slate-500 block">تصمیم موتور فرآیند (Rule Engine):</span>
              <p className="font-bold mt-2">
                {result.decision === 'AUTO_APPROVE'
                  ? 'عبور خودکار به مرحله تایید استاد راهنما'
                  : 'توقف گردش کار و ابلاغ اصلاح به دانشجو'}
              </p>
            </div>
          </div>

          <p className="text-xs">{result.message}</p>
        </div>
      )}

      {/* لاگ ممیزی APIها */}
      <div className="card overflow-x-auto bg-white border border-slate-200 rounded-2xl shadow-sm">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-xs font-black text-slate-800">
            تاریخچه تراکنش‌ها و ممیزی وب‌سرویس‌ها (API Audit Trail)
          </h3>
          <span className="text-xs text-slate-400 font-mono">{apiLogs.length} فراخوانی اخیر</span>
        </div>

        <table className="w-full text-right text-xs rt rt--scroll">
          <caption className="sr-only">لاگ ممیزی فراخوانی‌های سرویس</caption>
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-extrabold">
              <th scope="col" className="p-3">سرویس</th>
              <th scope="col" className="p-3">آدرس اندپوینت</th>
              <th scope="col" className="p-3">وضعیت HTTP</th>
              <th scope="col" className="p-3">زمان تاخیر</th>
              <th scope="col" className="p-3">نتیجه</th>
            </tr>
          </thead>
          <tbody>
            {apiLogs.length === 0 && (
              <tr>
                <td colSpan={5} className="p-6 text-center text-slate-400">
                  هنوز فراخوانی در لاگ ممیزی ثبت نشده است.
                </td>
              </tr>
            )}
            {apiLogs.map(lg => (
              <tr key={lg.id} className="border-b border-slate-100">
                <th scope="row" className="p-3 font-bold text-slate-900">{lg.serviceName}</th>
                <td className="p-3 font-mono text-slate-600 truncate max-w-[200px]" dir="ltr">{lg.requestUrl}</td>
                <td className="p-3 font-mono font-bold text-emerald-800">{lg.responseStatus || 200}</td>
                <td className="p-3 font-mono text-slate-600">{lg.durationMs || 210}ms</td>
                <td className="p-3">
                  <span className="text-emerald-700 font-bold">✓ موفق</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
