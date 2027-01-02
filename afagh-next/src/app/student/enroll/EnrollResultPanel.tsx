'use client';

import Link from 'next/link';
import type { SubmitResult } from '@/lib/enroll-engine';

/** نتیجهٔ ثبت نهایی سبد: ثبت قطعی، اتاق انتظار، خطاهای سخت و نرم. */
export default function EnrollResultPanel({ result, busy, windowOpen, onRequestBypass, onRefer }: {
  result: SubmitResult;
  busy: boolean;
  windowOpen: boolean;
  onRequestBypass: (offeringId: number, kind: 'PREREQ' | 'EXAM_CONFLICT') => void;
  onRefer: (offeringId: number, reason?: string) => void;
}) {
  return (
        <div className="space-y-2" role="status" aria-live="polite">
          {result.ok && result.registered.length > 0 && (
            <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900 border border-emerald-300 font-bold space-y-2 shadow-sm">
              <div className="flex items-center justify-between">
                <span><span aria-hidden="true">🎉</span> ثبت قطعی شد: {result.registered.join('، ')}</span>
                <Link prefetch={false}
                  href="/student/schedule"
                  className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black px-4 py-2 rounded-xl shadow transition-all inline-flex items-center gap-1.5"
                >
                  <span><span aria-hidden="true">📄</span></span>
                  <span>مشاهده و چاپ تاییدیه انتخاب واحد و برنامه هفتگی</span>
                </Link>
              </div>
            </div>
          )}
          {result.waitlisted.length > 0 && (
            <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800 border border-amber-200">
              اتاق انتظار (ظرفیت تکمیل): {result.waitlisted.join('، ')} — با آزادشدن ظرفیت، به‌طور خودکار ثبت می‌شوید و اعلان می‌گیرید.
            </p>
          )}
          {result.droppedCart && result.droppedCart.length > 0 && (
            <div className="rounded-xl bg-sky-50 p-3 text-sm text-sky-900 border border-sky-200 space-y-1">
              <p className="font-bold">
                این ردیف‌ها به‌طور خودکار از سبد حذف شدند و در این ثبت نیامدند (بقیهٔ سبد ثبت شد):
              </p>
              {result.droppedCart.map((d, i) => (
                <p key={i}>• «{d.title}» — {d.reason}</p>
              ))}
            </div>
          )}
          {result.hardErrors.map((e, i) => (
            <p key={i} className="rounded-xl bg-red-50 p-3 text-sm text-red-800 border border-red-200 font-bold">
              
              <span aria-hidden="true">⛔</span> {e}
            </p>
          ))}
          {result.softErrors.map((e, i) => (
            <div key={i} className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 border border-amber-200 flex items-center justify-between">
              <span><span aria-hidden="true">⚠️</span> {e.msg}</span>
              <div className="flex flex-wrap items-center gap-1.5 mr-2">
                {e.msg.startsWith('تداخل نرم امتحان') && (
                  <button
                    className="bg-white hover:bg-amber-100 text-amber-800 border border-amber-400 rounded-lg !py-1 !px-2 text-xs font-bold disabled:opacity-50"
                    disabled={busy || !windowOpen}
                    onClick={() => onRequestBypass(e.offeringId, 'EXAM_CONFLICT')}
                  >
                    درخواست بدون رعایت تداخل امتحانی
                  </button>
                )}
                <button
                  className="btn-ghost !py-1 !px-2 text-xs"
                  disabled={busy}
                  onClick={() => onRefer(e.offeringId, e.msg)}
                >
                  ارجاع به کمیسیون موارد خاص
                </button>
              </div>
            </div>
          ))}
        </div>
  );
}
