// ════════════════════════════════════════════════════════════════════════
//  مدل، نقشه‌های برچسب و اجزای کوچکِ مشترکِ صفحهٔ حسابداری
//  (اقدام ۴ موج ۲ — فاز ۳: استخراج از AccountingClient)
//  تایپ‌ها/کمکی‌ها/اجزای مشترک بین تب‌ها؛ در AccountingClient بازصادر می‌شوند.
// ════════════════════════════════════════════════════════════════════════
import type { ReactNode } from 'react';
import { faNum, jalaliSmart } from '@/lib/report-format';

export type AccountRow = {
 id: number;
 code: string;
 name: string;
 type: string;
 normalSide: string;
 parentId: number | null;
 level: number;
 isActive: boolean;
 isPostable: boolean;
};

export type PeriodRow = {
 id: number;
 title: string;
 startDate: string;
 endDate: string;
 status: 'OPEN' | 'CLOSED';
 closedAt: string | null;
};

export type VoucherLineRow = {
 id: number;
 accountCode: string;
 accountName: string;
 debit: number;
 credit: number;
 description: string | null;
 studentLabel: string | null;
 termCode: string | null;
};

export type VoucherRow = {
 id: number;
 voucherNo: number;
 voucherDate: string;
 description: string | null;
 status: string;
 source: string;
 totalDebit: number;
 totalCredit: number;
 lineCount: number;
 lines: VoucherLineRow[];
};

export type PostingRuleRow = {
 eventKey: string;
 debitAccountCode: string;
 creditAccountCode: string;
 debitName: string | null;
 creditName: string | null;
 isActive: boolean;
};

export type ReconciliationRow = {
 ledgerRows: number;
 postedVouchers: number;
 unmatchedLedgerRows: number;
 unbalancedVouchers: number;
 closedPeriodViolations: number;
 duplicateSourceRefs: number;
};

export type TrialSummary = {
 periodTitle: string | null;
 from: string | null;
 to: string | null;
 debit: number;
 credit: number;
 accountCount: number;
 rows: { code: string; name: string; type: string; debit: number; credit: number; balance: number }[];
};

export type AccountingProps = {
 universityTitle: string;
 todayIso: string;
 canReopen: boolean;
 openingThisMonth: boolean;
 accounts: AccountRow[];
 periods: PeriodRow[];
 vouchers: VoucherRow[];
 rules: PostingRuleRow[];
 reconciliation: ReconciliationRow | null;
 trial: TrialSummary;
};

// ══════════════════════════════════════════════════════════════════════
// واژگانِ فارسی
// ══════════════════════════════════════════════════════════════════════

export const ACCOUNT_TYPE_FA: Record<string, string> = {
 ASSET: 'دارایی',
 LIABILITY: 'بدهی',
 EQUITY: 'سرمایه',
 REVENUE: 'درآمد',
 EXPENSE: 'هزینه',
};
export const ACCOUNT_TYPES = ['ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE'] as const;

export const SIDE_FA: Record<string, string> = { DEBIT: 'بدهکار', CREDIT: 'بستانکار' };

export const VOUCHER_STATUS_FA: Record<string, string> = {
 POSTED: 'ثبت‌شده',
 REVERSED: 'برگشت‌خورده',
 DRAFT: 'پیش‌نویس',
};

export const SOURCE_FA: Record<string, string> = {
 LEDGER: 'دفتر دانشجو',
 MANUAL: 'دستی',
 OPENING: 'افتتاحیه',
 PAYROLL: 'حقوق و دستمزد',
 EXPENSE: 'هزینه',
 CONTRACTOR: 'پیمانکار',
 BACKFILL: 'بازسازی',
};

export const PERIOD_STATUS_FA: Record<string, string> = { OPEN: 'باز', CLOSED: 'بسته' };

/**
 * فهرستِ کانونیِ رویداد‌ها — عیناً `student_ledger."transactionType"`.
 * ⚠ با `ck_student_ledger_txn_type` در schema و با فهرستِ actions.ts هم‌گام است.
 */
export const EVENT_TYPES: { key: string; label: string }[] = [
 { key: 'TUITION_FIXED', label: 'شهریهٔ ثابت' },
 { key: 'TUITION_VARIABLE', label: 'شهریهٔ متغیر' },
 { key: 'TUITION_CHARGE', label: 'شهریه (موتور یکپارچه)' },
 { key: 'CHARGE', label: 'شارژ دستی' },
 { key: 'PAYMENT', label: 'پرداخت' },
 { key: 'POS_PAYMENT', label: 'پرداخت کارت‌خوان' },
 { key: 'POS_REFUND', label: 'برگشت کارت‌خوان' },
 { key: 'CREDIT', label: 'بستانکاری' },
 { key: 'LOAN', label: 'وام' },
 { key: 'SPONSORSHIP', label: 'پوشش بنیاد' },
 { key: 'DISCOUNT_FIXED', label: 'تخفیف شهریهٔ ثابت' },
 { key: 'DISCOUNT_VARIABLE', label: 'تخفیف شهریهٔ متغیر' },
 { key: 'SUBJECT_ADDITIVE', label: 'افزایش موضوعی' },
 { key: 'SUBJECT_DEDUCTIVE', label: 'کاهش موضوعی' },
 { key: 'TUITION_ADJUST_INC', label: 'تعدیل افزایشی شهریه' },
 { key: 'TUITION_ADJUST_DEC', label: 'تعدیل کاهشی شهریه' },
 { key: 'TUITION_BATES', label: 'تخفیف سما (بیتس)' },
 { key: 'TUITION_BATES_FIXED', label: 'تخفیف ثابت (سما)' },
 { key: 'TUITION_BATES_VARIABLE', label: 'تخفیف متغیر (سما)' },
 { key: 'TUITION_BATES_AMOUNT', label: 'تخفیف مبلغی (سما)' },
];

// ══════════════════════════════════════════════════════════════════════
// کمکی‌ها
// ══════════════════════════════════════════════════════════════════════

/** «۱۲٬۳۴۵ ریال» — منفی با علامتِ پیش از عدد تا در RTL جابه‌جا نشود */
export function money(value: number | null | undefined): string {
 const n = Number(value);
 if (!Number.isFinite(n)) return '—';
 const r = Math.round(n);
 return `${r < 0 ? '−' : ''}${faNum(Math.abs(r).toLocaleString('en-US'))} ریال`;
}

/** ارقامِ فارسی/عربی → لاتین */
export function toLatinDigits(value: string): string {
 return value
 .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
 .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

/** ورودیِ مبلغ → عددِ صحیحِ نامنفی (برای جمعِ زندهٔ فرم) */
export function parseAmount(value: string): number {
 const digits = toLatinDigits(value).replace(/[^\d]/g, '');
 if (!digits) return 0;
 const n = Number(digits);
 return Number.isFinite(n) ? n : 0;
}

/** «2025-11-01» → «۱۴۰۴/۰۸/۱۰» */
export function dateFa(value: string | null | undefined): string {
 if (!value) return '—';
 return jalaliSmart(value);
}

let lineSeq = 0;
export function newLine(): LineDraft {
 lineSeq += 1;
 return { key: `ln-${lineSeq}`, accountId: '', debit: '', credit: '' };
}

export function Card({
 title,
 desc,
 action,
 children,
}: {
 title: string;
 desc?: string;
 action?: ReactNode;
 children: ReactNode;
}) {
 return (
 <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
 <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
 <div>
 <h2 className="text-sm font-black text-slate-900">{title}</h2>
 {desc ? <p className="mt-1 text-2xs leading-5 text-slate-500">{desc}</p> : null}
 </div>
 {action}
 </div>
 {children}
 </section>
 );
}

export function ErrorBox({ text }: { text: string }) {
 if (!text) return null;
 return (
 <div className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-2xs font-bold text-rose-800">{text}</div>
 );
}

export function EmptyRow({ colSpan, text }: { colSpan: number; text: string }) {
 return (
 <tr>
 <td colSpan={colSpan} className="px-2 py-6 text-center text-xs text-slate-500">
 {text}
 </td>
 </tr>
 );
}

// ══════════════════════════════════════════════════════════════════════
// ویرایشگرِ ردیف‌های سند (مشترک بین سندِ دستی و افتتاحیه)
// ══════════════════════════════════════════════════════════════════════

export type LineDraft = { key: string; accountId: string; debit: string; credit: string };
