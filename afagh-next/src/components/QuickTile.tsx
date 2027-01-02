import Link from 'next/link';

/**
 * کاشی «دسترسی سریع» مشترک همهٔ کارتابل‌ها — بازخورد کارتابل موبایل:
 * آیکون جا می‌گرفت و کاشی را کشیده می‌کرد؛ حالا هر کاشی فقط متن روی
 * زمینهٔ رنگی ملایم است و نشان (badge) اختیاری زیر عنوان می‌نشیند.
 */
export default function QuickTile({
  href,
  title,
  desc,
  tint,
  badge,
  badgeTint,
  badgePulse = false,
}: {
  href: string;
  title: string;
  /** توضیح فقط در دسکتاپ نمایش داده می‌شود (موبایل متن جمع‌وجور می‌ماند) */
  desc?: string;
  /** کلاس‌های tint کامل کاشی: bg + border + text + hover:bg */
  tint: string;
  /** نشان اختیاری (مثل «رسمی» / «تحصیلات تکمیلی») */
  badge?: string;
  /** کلاس‌های رنگ نشان — پیش‌فرض خنثی */
  badgeTint?: string;
  badgePulse?: boolean;
}) {
  return (
    <Link
      prefetch={false}
      href={href}
      className={`${tint} p-2 sm:p-4 rounded-xl sm:rounded-2xl border shadow-xs hover:shadow-md transition h-full flex flex-col items-center justify-center text-center gap-1`}
    >
      <h3 className="font-extrabold text-3xs sm:text-sm leading-tight line-clamp-2">{title}</h3>
      {badge && (
        <span
          className={`inline-flex items-center rounded-full px-2 py-0.5 text-3xs font-bold ${badgeTint ?? 'bg-white/70 ring-1 ring-inset ring-black/10'}`}
        >
          {badgePulse && <span className="ml-1 h-1.5 w-1.5 animate-pulse rounded-full bg-current" aria-hidden="true" />}
          {badge}
        </span>
      )}
      {desc && <p className="hidden sm:block text-2xs leading-4 opacity-80">{desc}</p>}
    </Link>
  );
}
