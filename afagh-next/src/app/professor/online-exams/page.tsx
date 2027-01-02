import Link from 'next/link';

export const dynamic = 'force-dynamic';

/**
 * هاب «آزمون آنلاین» کارتابل استاد: نقطهٔ ورود یک‌کلیکی به تعریف آزمون،
 * بانک سوالات (درس‌محور)، فهرست آزمون‌های من و گزارش پایش.
 * گارد نقش PROFESSOR در `professor/layout.tsx` اعمال می‌شود.
 *
 * طراحی کارت: متن کم + توضیح کامل فقط با هاور (در موبایل همان یک خط می‌ماند).
 */
const CARDS = [
  {
    href: '/admin/online-exams',
    icon: '📝',
    title: 'آزمون‌های من',
    desc: 'فهرست، ساخت، پایش لحظه‌ای و تصحیح',
    more: 'از هر آزمون مستقیم به سازنده، پایش، تصحیح و گزارش بروید.',
  },
  {
    href: '/admin/question-bank',
    icon: '🗂️',
    title: 'بانک سوالات',
    desc: 'سؤال تک‌به‌تک، متن انبوه و واردسازی اکسل',
    more: 'برای هر درس یک بانک بسازید و سؤال‌ها را داخل آن مدیریت و تأیید کنید.',
  },
  {
    href: '/admin/online-exams/reports',
    icon: '📊',
    title: 'گزارش پایش',
    desc: 'حضور، پیشرفت و وضعیت تلاش‌ها',
    more: 'گزارش تجمیعی و فقط‌خواندنی از پایش آزمون‌ها (بدون هیچ تغییر داده).',
  },
  {
    href: '/admin/exam-reviews',
    icon: '⚖️',
    title: 'اعتراض و بازبینی نمره',
    desc: 'پاسخ به اعتراض و بازبینی مصحح دوم',
    more: 'پرونده‌های بازبینی تخصیص‌یافته به شما (مصحح دوم / مدیرگروه).',
  },
] as const;

export default function ProfessorOnlineExamsHubPage() {
  return (
    <main className="min-w-0 flex-1 p-4 md:p-6" dir="rtl">
      <div className="space-y-4">
        <div>
          <Link prefetch={false} href="/professor"
            className="mb-1 inline-flex min-h-[36px] items-center text-2xs font-bold text-slate-500 hover:text-sky-700">
            ← بازگشت به کارتابل استاد
          </Link>
          <h1 className="text-xl font-black text-slate-900">آزمون آنلاین</h1>
          <p className="text-xs text-slate-500">
            سؤال‌ها را در بانک درس خود بسازید، آزمون بسازید و پایش، تصحیح و گزارش بگیرید.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {CARDS.map(c => (
            <Link
              prefetch={false}
              key={c.href}
              href={c.href}
              className="group relative flex min-h-[44px] flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-sky-400 hover:shadow-md"
            >
              {/* نوار رنگی که با هاور پر می‌شود */}
              <span aria-hidden="true"
                className="absolute inset-y-0 right-0 w-1 origin-top scale-y-0 bg-sky-600 transition-transform duration-300 group-hover:scale-y-100" />
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-lg transition duration-200 group-hover:bg-sky-600 group-hover:shadow-sm">
                  {c.icon}
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-black text-slate-900 transition-colors group-hover:text-sky-800">{c.title}</h2>
                  <p className="mt-0.5 text-xs text-slate-500">{c.desc}</p>
                  <p className="max-h-0 overflow-hidden text-2xs leading-5 text-slate-500 opacity-0 transition-all duration-300 group-hover:mt-1.5 group-hover:max-h-24 group-hover:opacity-100">
                    {c.more}
                  </p>
                </div>
              </div>
              <span className="mt-3 inline-flex w-fit translate-y-1 items-center gap-1 text-2xs font-bold text-sky-700 opacity-0 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100">
                ورود <span aria-hidden="true">←</span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
