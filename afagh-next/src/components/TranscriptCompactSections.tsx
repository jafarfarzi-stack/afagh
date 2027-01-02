import type { ReactNode } from 'react';
import { buildTermSummary, fixedSummaryGrid } from '@/lib/finance-rules/term-summary';
import type { TranscriptTermView, TranscriptTotalsView } from './FinancialTranscript';
import { fa, balanceBadge, TermTitle } from './transcript-shared';

// ── بلوک‌های پایانی کارنامه: جمع کل، خلاصهٔ ترم، ریز ترم‌ها و تخفیف صددرصدی ──

/**
 * بلوک «جمع کل دوره».
 *
 * ⚠ در سندِ سما این بلوک **آخرین** بخشِ سند است (نه ابتدای آن) — درخواستِ
 * صریحِ کاربر: جمعِ کل باید در پایانِ کارنامه بیاید تا خواننده بعد از دیدنِ
 * ریزِ ترم‌ها به عددِ نهایی برسد. به همین دلیل از بدنهٔ اصلی بیرون کشیده
 * شده تا بتوان آن را دقیقاً در انتهای سند رندر کرد.
 */
export function TotalsBlock({
  totals,
  sumFixed,
  sumVariable,
  paidTotal,
  scopeLabel,
}: {
  totals: TranscriptTotalsView;
  sumFixed: number;
  sumVariable: number;
  paidTotal: number;
  scopeLabel?: string;
}) {
  const breakdown = (totals.discountBreakdown || []).filter((d) => d && d.amount !== 0);
  return (
    <div className="tr-breakdown break-inside-avoid rounded-lg border border-slate-700">
      <h3 className="border-b border-slate-700 bg-indigo-900 px-3 py-1.5 text-[12px] font-black text-white">
        {scopeLabel || 'جمع کل دوره'}
      </h3>
      <table className="tr-fin-totals w-full border-collapse text-center text-2xs rt">
        <caption className="sr-only">جمع مالی دوره</caption>
        <thead>
          <tr className="bg-slate-100 text-slate-700">
            <th scope="col" className="border border-slate-300 px-1 py-1.5">جمع شهریه (ریال)</th>
            <th scope="col" className="border border-slate-300 px-1 py-1.5">تخفیف‌ها</th>
            <th scope="col" className="border border-slate-300 px-1 py-1.5">پوشش بنیاد / خیرین</th>
            <th scope="col" className="border border-slate-300 px-1 py-1.5">پرداخت / چک وصولی / وام</th>
            <th scope="col" className="border border-slate-300 px-1 py-1.5">ماندهٔ نهایی</th>
          </tr>
        </thead>
        <tbody>
          <tr className="font-bold">
            <td className="border border-slate-300 px-1 py-1.5">
              {fa(totals.charges)}
              {/* تفکیکِ شهریه در همان خانه — کارشناس مالی بدون بازکردن ترم‌ها
                  می‌بیند چه سهمی ثابت و چه سهمی متغیر است. */}
              {(sumFixed > 0 || sumVariable > 0) && (
                <span className="mt-0.5 block text-[12px] font-medium text-slate-500">
                  ثابت {fa(sumFixed)} · متغیر {fa(sumVariable)}
                </span>
              )}
            </td>
            <td className="border border-slate-300 px-1 py-1.5 text-violet-700">
              {fa(totals.discounts)}
              {/* تفکیکِ تخفیف — «از چه نوعی و چقدر». بدون این خط، کارشناس مالی
                  فقط یک عدد می‌بیند و نمی‌تواند آن را با سما تطبیق بدهد. */}
              {breakdown.length > 0 && (
                <span className="mt-0.5 block space-y-0.5 text-[12px] font-medium text-slate-500">
                  {breakdown.map((d) => (
                    <span key={d.key} className="block">
                      {d.label}: {fa(d.amount)}
                    </span>
                  ))}
                </span>
              )}
            </td>
            <td className="border border-slate-300 px-1 py-1.5 text-indigo-700">
              {fa(totals.sponsorships)}
              {/* تفکیک: چه بخشی از پوشش از واریزِ واقعیِ بنیاد آمده است.
                  بدون این خط، کارشناس مالی نمی‌فهمد پوشش «سندِ واریز» دارد
                  یا فقط تخفیفِ دفتری است. */}
              {(totals.sponsorshipsFromDeposits ?? 0) > 0 && (
                <span className="mt-0.5 block text-[12px] font-medium text-slate-500">
                  از واریز بنیاد {fa(totals.sponsorshipsFromDeposits ?? 0)}
                </span>
              )}
              {(totals.charityCoverage ?? 0) > 0 && (
                <span className="mt-0.5 block text-[12px] font-medium text-teal-700">
                  از خیرین {fa(totals.charityCoverage ?? 0)}
                </span>
              )}
            </td>
            <td className="border border-slate-300 px-1 py-1.5 text-emerald-700">{fa(paidTotal)}</td>
            <td className={`border border-slate-300 px-1 py-1.5 text-[13px] font-black ${totals.balance > 0 ? 'text-rose-700' : totals.balance < 0 ? 'text-emerald-700' : 'text-slate-700'}`}>
              {fa(Math.abs(totals.balance))}
            </td>
          </tr>
          <tr>
            <td colSpan={5} className="border border-slate-300 bg-slate-50 px-2 py-1.5 text-2xs font-bold text-slate-700">
              {totals.balance > 0
                ? `ماندهٔ بدهی دانشجو: ${fa(totals.balance)} ریال`
                : totals.balance < 0
                  ? `بستانکاری دانشجو: ${fa(Math.abs(totals.balance))} ریال`
                  : 'حساب تسویه است'}
              {totals.chequesPending > 0 && (
                <span className="text-amber-700">  — <span aria-hidden="true">⚠️</span> {fa(totals.chequesPending)} ریال چک وصول‌نشده در مانده لحاظ نشده است</span>
              )}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/**
 * خلاصهٔ ترم — سه قلم در هر سطر (به‌جای جدول ۸ تا ۱۰ ردیفی عمودی).
 * سه ردیف سه‌ستونه + یک ردیف «ماندهٔ ترم» در پایین؛ حدود ۵ ردیف کاغذ کمتر برای هر ترم.
 *
 * ⚠ ردیف‌ها از `buildTermSummary` (ماژولِ کانونیِ مشترک) می‌آیند تا
 * چیدمانِ کارتی (نوع الف) و چیدمانِ تخت (نوع ب) **دقیقاً یک ردیف‌ها** را
 * نشان بدهند — درخواستِ «یکسان‌سازی ردیف‌های پایینِ هر ترم».
 */
export function TermSummary({ t, priorBalance = 0 }: { t: TranscriptTermView; priorBalance?: number }) {
  type Cell = { label: string; value: string; cls?: string; bold?: boolean };

  /**
   * شبکهٔ خلاصه الگوی ثابت دارد (درخواست کاربر): عنوان‌ها و ترتیب ردیف‌ها
   * در تمام ترم‌ها یکسان است؛ هر ردیف یا مبلغِ خودش را میگیرد یا صفر.
   * سه نوع تخفیفِ سما ردیفِ اختصاصی دارد — ردیف بر اساسِ موجود بودنِ نوع
   * اضافه/حذف نمیشود (همان چیزی که جدول را نامرتب مینمود).
   */
  const summary = buildTermSummary(t, priorBalance);
  const items: Cell[] = fixedSummaryGrid(summary).map((c) => ({
    label: c.label,
    value: fa(c.value),
    cls: c.cls,
    bold: c.bold,
  }));
  // پرکردن ردیف آخر تا شبکهٔ سهستونه بههم نریزد
  while (items.length % 3 !== 0) items.push({ label: '', value: '' });
  const grid: Cell[][] = [];
  for (let i = 0; i < items.length; i += 3) grid.push(items.slice(i, i + 3));

  return (
    <table className="tr-fin-sum w-full border-collapse border border-slate-700 text-[12px] rt" style={{ tableLayout: 'fixed' }}>
      <caption className="sr-only">خلاصهٔ مالی ترم</caption>
      <colgroup>
        {[0, 1, 2].map((i) => (
          <col key={i} style={{ width: '33.33%' }} />
        ))}
      </colgroup>
      <thead>
        <tr>
          <th scope="col" colSpan={3} className="border border-slate-300 bg-slate-100 px-1 py-1 text-center font-bold text-slate-700">
            خلاصهٔ مالی ترم — به ریال
          </th>
        </tr>
      </thead>
      <tbody>
        {grid.map((r, ri) => (
          <tr key={ri} className={r.some((c) => c.bold) ? 'bg-slate-50' : ''}>
            {r.map((c, ci) => (
              <td key={ci} className="tr-sum-cell border border-slate-300 px-1 py-1 align-middle">
                {/* برچسب و مبلغ در یک سلول تا هیچ‌کدام بریده نشود */}
                <div className="flex items-baseline justify-between gap-1">
                  <span className={`text-slate-600 ${c.bold ? 'font-bold text-slate-800' : ''}`}>{c.label}</span>
                  <span className={`shrink-0 ${c.bold ? 'font-black text-slate-900' : 'font-bold'} ${c.cls || ''}`}>{c.value}</span>
                </div>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ══════════════════════════════════════════════════════════════════════
//  جدولِ فشردهٔ ریزِ ترم‌ها + شرح تخفیف‌های صددرصدی (درخواست کاربر)
// ══════════════════════════════════════════════════════════════════════

/** جمعِ اقلام تخفیف «باتی» (سما) — کلید‌هایی که با BATES آغاز میشوند */
function batesDiscountOf(t: TranscriptTermView): number {
  return (t.discountBreakdown || [])
    .filter((d) => String(d.key || '').startsWith('BATES'))
    .reduce((a, d) => a + (Number(d.amount) || 0), 0);
}

/** آیا تخفیف‌های ترم، شهریهٔ همان ترم را کامل پوشش میدهند (تخفیف صددرصدی)؟ */
function isFullDiscountTerm(t: TranscriptTermView): boolean {
  return t.charges > 0 && t.discounts >= t.charges;
}

/**
 * جدولِ فشردهٔ ریزِ ترم‌ها — طرحِ درخواستی کاربر («زیر ریز جزئیات را مثل این
 * طراحی کن»): برای هر ترم یک ردیف و ردیفِ «مجموع (کل)» زیرِ هر ستون.
 * در هر دو چیدمان (نوع الف و ب) استفاده میشود؛ به همین دلیل export است.
 *
 * ⚠ ستونهای «تخفیف مقطع» و «تخفیف ویژه» در موتور مالی (getStudentFinance /
 *   buildTranscript) هیچ منبعِ داده ندارند — عمداً «—» چاپ میشوند تا عددِ
 *   ساختگی وارد سندِ رسمی نشود (شکافِ داده، جداگانه گزارش شده است).
 */
export function TermCompactTable({
  terms,
  totals,
  sumFixed,
  sumVariable,
  totalNet,
  footerExtra,
}: {
  terms: TranscriptTermView[];
  totals: TranscriptTotalsView;
  paidTotal: number;
  sumFixed: number;
  sumVariable: number;
  totalNet: number;
  /** محتوای اضافیِ پاصفحه — «جمع کل دوره» داخلِ همین جدول (یکپارچه). */
  footerExtra?: ReactNode;
}) {
  const grand = balanceBadge(totals.balance);
  const th = 'border border-slate-300 bg-slate-100 px-0.5 py-1 text-center font-bold text-slate-700';
  const td = 'border border-slate-300 px-0.5 py-1 text-center';

  /**
   * اقلامِ تخفیف بر اساسِ کلیدِ کانونی — هر نوع، ستونِ مستقل.
   * کاربر خواست «ثابت/متغیر/مبلغی» مثلِ سما جدا دیده شوند و دو ستونِ
   * همیشه‌خالیِ «تخفیف مقطع» و «تخفیف ویژه» حذف شوند.
   */
  const sumKeys = (t: TranscriptTermView, keys: string[]): number =>
    (t.discountBreakdown || [])
      .filter((d) => d && keys.includes(String(d.key || '')))
      .reduce((a, d) => a + (Number(d.amount) || 0), 0);

  const FIXED_KEYS = ['BATES_FIXED', 'DISCOUNT_FIXED'];
  const VAR_KEYS = ['BATES_VARIABLE', 'DISCOUNT_VARIABLE'];
  const AMOUNT_KEYS = ['BATES_AMOUNT'];

  const discFixed = (t: TranscriptTermView) => sumKeys(t, FIXED_KEYS);
  const discVar = (t: TranscriptTermView) => sumKeys(t, VAR_KEYS);
  const discAmount = (t: TranscriptTermView) => sumKeys(t, AMOUNT_KEYS);
  // باقی‌ماندهٔ تخفیف (بیتسِ ادغام‌شده، کاهش موضوعی، تعدیل افزایشی)
  const discOther = (t: TranscriptTermView) =>
    Math.max(0, (Number(t.discounts) || 0) - discFixed(t) - discVar(t) - discAmount(t));
  const sponsorOnly = (t: TranscriptTermView) =>
    Math.max(0, (Number(t.sponsorships) || 0) - (Number(t.charityCoverage) || 0));
  const charityOf = (t: TranscriptTermView) => Number(t.charityCoverage) || 0;
  const loanOf = (t: TranscriptTermView) => Number(t.loans) || 0;
  // وام ستونِ جداگانه دارد؛ «پرداختی» فقط پولِ نقدی/چکِ وصولی است تا دوبار شمرده نشود.
  const paidOf = (t: TranscriptTermView) =>
    (Number(t.payments) || 0) + (Number(t.chequesCleared) || 0);

  const sumOf = (f: (t: TranscriptTermView) => number) =>
    terms.reduce((a, t) => a + f(t), 0);

  type Col = {
    w: string;
    label: string;
    tdCls?: string;
    cell: (t: TranscriptTermView) => ReactNode;
    foot: ReactNode;
  };

  const cols: Col[] = [
    { w: '16%', label: 'نیمسال', tdCls: 'text-right font-bold', cell: (t) => <TermTitle t={t} compact />, foot: 'مجموع (کل)' },
    { w: '9%', label: 'شهریهٔ ثابت', tdCls: 'font-mono', cell: (t) => fa(t.tuitionFixed), foot: fa(sumFixed) },
    { w: '9%', label: 'شهریهٔ متغیر', tdCls: 'font-mono', cell: (t) => fa(t.tuitionVariable), foot: fa(sumVariable) },
    { w: '8%', label: 'تخفیف ثابت', tdCls: 'font-mono text-violet-700', cell: (t) => fa(discFixed(t)), foot: fa(sumOf(discFixed)) },
    { w: '8%', label: 'تخفیف متغیر', tdCls: 'font-mono text-violet-700', cell: (t) => fa(discVar(t)), foot: fa(sumOf(discVar)) },
    { w: '8%', label: 'تخفیف مبلغی', tdCls: 'font-mono text-violet-700', cell: (t) => fa(discAmount(t)), foot: fa(sumOf(discAmount)) },
    { w: '6%', label: 'سایر تخفیف', tdCls: 'font-mono text-violet-700', cell: (t) => fa(discOther(t)), foot: fa(sumOf(discOther)) },
    { w: '8%', label: 'پوشش بنیاد', tdCls: 'font-mono text-indigo-700', cell: (t) => fa(sponsorOnly(t)), foot: fa(sumOf(sponsorOnly)) },
    { w: '6%', label: 'پوشش خیرین', tdCls: 'font-mono text-teal-700', cell: (t) => fa(charityOf(t)), foot: fa(sumOf(charityOf)) },
    { w: '7%', label: 'وام', tdCls: 'font-mono text-sky-700', cell: (t) => fa(loanOf(t)), foot: fa(sumOf(loanOf)) },
    { w: '7%', label: 'پرداختی', tdCls: 'font-mono text-emerald-700', cell: (t) => fa(paidOf(t)), foot: fa(sumOf(paidOf)) },
    {
      w: '8%',
      label: 'مانده',
      tdCls: 'font-mono font-black',
      cell: (t) => (
        <span className={t.balance > 0 ? 'text-rose-700' : t.balance < 0 ? 'text-emerald-700' : 'text-slate-700'}>
          {fa(Math.abs(t.balance))}
        </span>
      ),
      foot: <span className={grand.cls}>{fa(Math.abs(totals.balance))}</span>,
    },
  ];

  return (
    <div className="tr-breakdown break-inside-avoid">
      <h3 className="mb-1 border-b-2 border-slate-800 pb-1 text-[12px] font-black text-slate-900">ریز جزئیات ترم‌ها — به ریال</h3>
      <table className="tr-fin-list w-full border-collapse border border-slate-700 text-center text-3xs rt" style={{ tableLayout: 'fixed' }}>
        <caption className="sr-only">ریز جزئیات ترم‌ها</caption>
        <colgroup>
          {cols.map((c, i) => (
            <col key={i} style={{ width: c.w }} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {cols.map((c, i) => (
              <th key={i} scope="col" className={th}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {terms.map((t) => (
            <tr key={t.termId}>
              {cols.map((c, i) => (
                <td key={i} className={`${td} ${c.tdCls || ''}`}>{c.cell(t)}</td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-slate-800 bg-slate-50 font-black">
            {cols.map((c, i) => (
              <td key={i} className={`${td} ${c.tdCls || ''}`}>{c.foot}</td>
            ))}
          </tr>
          {footerExtra ? (
            <tr>
              <td colSpan={cols.length} className="border-t border-slate-400 p-0 align-top">
                {footerExtra}
              </td>
            </tr>
          ) : null}
        </tfoot>
      </table>
      <p className="mt-1 text-[12px] font-bold text-slate-600">
        کل دوره: شهریهٔ ثابت {fa(sumFixed)} · شهریهٔ متغیر {fa(sumVariable)} · خالص {fa(totalNet)} ریال
      </p>
    </div>
  );
}

/**
 * «شرح تخفیف‌های صددرصدی» — ترم‌هایی که تخفیفهایشان شهریهٔ همان ترم را کامل
 * پوشش میدهند (t.discounts >= t.charges). فقط وقتی چنین ترمی باشد رندر
 * میشود؛ اقلامِ تخفیف از discountBreakdown همان موتور کانونی میآید.
 */
export function FullDiscountSection({ terms }: { terms: TranscriptTermView[] }) {
  const full = terms.filter(isFullDiscountTerm);
  if (full.length === 0) return null;
  return (
    <div className="tr-breakdown break-inside-avoid mt-2 rounded-lg border border-violet-300 bg-violet-50/70 px-2 py-1.5">
      <h4 className="mb-1 text-2xs font-black text-violet-900">شرح تخفیف‌های صددرصدی</h4>
      <ul className="space-y-0.5 text-[12px] text-slate-700">
        {full.map((t) => (
          <li key={t.termId} className="flex flex-wrap items-baseline justify-between gap-1">
            <span className="font-bold">
              <TermTitle t={t} />
              {' — پوشش کامل شهریهٔ ترم با تخفیف'}
            </span>
            <span className="text-violet-800">
              {(t.discountBreakdown || [])
                .filter((d) => Number(d.amount) !== 0)
                .map((d) => `${d.label}: ${fa(d.amount)}`)
                .join(' · ') || `جمع تخفیف: ${fa(t.discounts)}`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
