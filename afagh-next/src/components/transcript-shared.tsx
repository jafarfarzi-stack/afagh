import { faDigits } from '@/lib/calendar';
import { normalizeTermCode } from '@/lib/scheduling-core';
import type { TranscriptTermView } from './FinancialTranscript';

/** نمایش عدد به ارقام فارسی با جداکنندهٔ هزارگان. */
export const fa = (n: number | null | undefined) => Number(n || 0).toLocaleString('fa-IR');

export function TermTitle({ t, compact = false }: { t: TranscriptTermView; compact?: boolean }) {
  const norm = normalizeTermCode(t.termCode);
  if (!norm) return <>{t.termTitle || '—'}</>;
  if (norm.termType === 'EQUIVALENCE') return <>نیمسال معادل‌سازی</>;
  const year = <span dir="ltr">{faDigits(norm.displayYear)}</span>;
  // ترم تابستان در کارنامه با عنوان «دوره تابستانی» آورده می‌شود (درخواست کاربر).
  if (norm.termType === 'SUMMER') return <>دوره تابستانی {year}</>;
  // compact = ستونِ باریکِ جدول (۱۶٪): «سال تحصیلی» حذف می‌شود تا دوخطی نشود.
  if (compact) return <>{`${norm.displaySemester} `}{year}</>;
  return <>{`${norm.displaySemester} سال تحصیلی `}{year}</>;
}

export function balanceBadge(balance: number): { text: string; cls: string } {
  if (balance > 0) return { text: 'بدهکار', cls: 'bg-rose-100 text-rose-800 border-rose-300' };
  if (balance < 0) return { text: 'بستانکار', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' };
  return { text: 'تسویه', cls: 'bg-slate-100 text-slate-700 border-slate-300' };
}
