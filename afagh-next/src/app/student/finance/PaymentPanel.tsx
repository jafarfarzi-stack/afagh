'use client';

import { useState } from 'react';
import { notify } from '@/lib/ui-feedback';

/** تصویرِ قابل مصرفِ وضعیتِ سیاست — بدون import از ماژول server-only */
type PolicyStateView = {
  allowed: boolean;
  error: string | null;
  previousDebt: number;
  currentFixedTuition: number;
  advanceRequired: number;
  advancePaid: number;
  fixedPaid: number;
  requiredAmount: number;
};

/**
 * پنل پرداخت آنلاینِ شهریه — کارتابل مالی دانشجو.
 *
 * 🚫 مبلغ را کلاینت تعیین نمی‌کند: فقط «نوع» (`kind`) فرستاده می‌شود و سرور
 *    (`/api/payment/start`) مبلغِ معتبر را از دفتر/شهریه محاسبه میکند.
 * 🔒 مسیر پرداخت از نشستِ دانشجو محافظت میشود و نتیجهٔ درگاه بعداً
 *    توسط callback با تأیید امضا ثبت میشود — اینجا فقط ریدایرکت میشویم.
 */
export default function PaymentPanel({
  state,
  termId,
  termTitle,
  payResult,
}: {
  state: PolicyStateView | null;
  termId: number | null;
  termTitle: string;
  payResult?: string;
}) {
  const [busy, setBusy] = useState<string | null>(null);

  const start = async (kind: 'FIXED' | 'ADVANCE' | 'BALANCE') => {
    if (!termId) {
      notify('نیمسالِ جاری مشخص نیست؛ پرداخت ممکن نیست.', 'error');
      return;
    }
    setBusy(kind);
    try {
      const res = await fetch('/api/payment/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, termId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !data?.redirectUrl) {
        notify(data?.error || 'آغاز پرداخت ممکن نشد؛ لطفاً کمی بعد دوباره تلاش کنید.', 'error');
        return;
      }
      window.location.href = data.redirectUrl;
    } catch {
      notify('ارتباط با سامانهٔ پرداخت برقرار نشد.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const fa = (n: number) => Math.round(n || 0).toLocaleString('fa-IR');
  const allowed = state?.allowed ?? true;
  const amounts = [
    {
      kind: 'FIXED' as const,
      label: 'پرداخت شهریهٔ ثابت نیمسال',
      amount: Math.max(0, state?.currentFixedTuition ? state.currentFixedTuition - state.fixedPaid : 0),
    },
    {
      kind: 'ADVANCE' as const,
      label: 'پرداخت علیالحسابِ مقطع',
      amount: Math.max(0, state?.advanceRequired ? state.advanceRequired - state.advancePaid : 0),
    },
    {
      kind: 'BALANCE' as const,
      label: 'پرداخت ماندهٔ بدهی نیمسال‌های قبل',
      amount: Math.max(0, state?.previousDebt ?? 0),
    },
  ].filter(a => a.amount > 0);

  return (
    <section className="card print:hidden mt-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-extrabold text-slate-800 text-sm">💳 پرداخت آنلاین شهریه</h2>
          <p className="text-xs text-slate-500 mt-1">
            نیمسال: {termTitle || '—'} — وضعیت قفلِ انتخاب واحد:{' '}
            <span className={allowed ? 'font-bold text-emerald-700' : 'font-bold text-rose-700'}>
              {allowed ? 'باز' : 'بسته'}
            </span>
          </p>
        </div>
        {payResult === 'success' && (
          <span className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
            پرداخت تأیید شد و در دفتر مالی شما ثبت گردید.
          </span>
        )}
        {payResult === 'failed' && (
          <span className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">
            پرداخت تأیید نشد. در صورت کسر وجه، با امور مالی تماس بگیرید.
          </span>
        )}
        {payResult === 'cancelled' && (
          <span className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">
            پرداخت توسط شما لغو شد.
          </span>
        )}
      </div>

      {state?.error && (
        <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
          🔒 {state.error}
        </div>
      )}

      {amounts.length === 0 ? (
        <p className="mt-3 text-xs text-slate-600">
          بدهی یا مبلغ قابل پرداختی برای این نیمسال ثبت نشده است.
        </p>
      ) : (
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          {amounts.map(a => (
            <button
              key={a.kind}
              type="button"
              disabled={busy !== null}
              onClick={() => start(a.kind)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-3 text-right text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
            >
              <div>{a.label}</div>
              <div className="mt-1 text-sm font-extrabold text-emerald-700">{fa(a.amount)} ریال</div>
              {busy === a.kind && <div className="mt-1 text-xs text-slate-500">در حال انتقال به درگاه…</div>}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
