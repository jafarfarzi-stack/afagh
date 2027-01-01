import Link from 'next/link';

export const dynamic = 'force-dynamic';

/**
 * هاب «آزمون آنلاین» کارتابل استاد: نقطهٔ ورود یک‌کلیکی به تعریف آزمون،
 * بانک سوالات (درس‌محور)، فهرست آزمون‌های من و گزارش پایش.
 * گارد نقش PROFESSOR در `professor/layout.tsx` اعمال می‌شود.
 */
const CARDS = [
  {
    href: '/admin/online-exams#new-exam',
    title: 'تعریف آزمون جدید',
    desc: 'برای ارائهٔ درس ترم جاری آزمون بسازید؛ نوع، زمان و تنظیمات را در سازندهٔ آزمون کامل کنید.',
    cta: 'ساخت آزمون',
  },
  {
    href: '/admin/question-bank',
    title: 'بانک سوالات',
    desc: 'برای درس‌های خاص بانک سؤال بسازید و سؤال‌ها را داخل هر بانک مدیریت، تأیید یا وارد کنید.',
    cta: 'ورود به بانک سوالات',
  },
  {
    href: '/admin/online-exams#exams',
    title: 'آزمون‌های آنلاین من',
    desc: 'فهرست آزمون‌های شما؛ از هر آزمون مستقیم به سازنده، پایش لحظه‌ای، تصحیح و گزارش بروید.',
    cta: 'مشاهده آزمون‌ها',
  },
  {
    href: '/admin/online-exams/reports',
    title: 'گزارش پایش',
    desc: 'گزارش تجمیعی و فقط‌خواندنی از پایش آزمون‌ها (حضور، پیشرفت و وضعیت تلاش‌ها).',
    cta: 'دیدن گزارش پایش',
  },
] as const;

export default function ProfessorOnlineExamsHubPage() {
  return (
    <main className="min-w-0 flex-1 p-4 md:p-6" dir="rtl">
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-black text-slate-900">آزمون آنلاین</h1>
          <p className="text-xs text-slate-500">
            آزمون جدید بسازید، سؤال‌ها را از بانک درس خود انتخاب کنید و آزمون‌ها را پایش، تصحیح و گزارش بگیرید.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {CARDS.map(c => (
            <Link
              prefetch={false}
              key={c.href}
              href={c.href}
              className="group flex min-h-[44px] flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-sky-300 hover:shadow"
            >
              <div>
                <h2 className="text-sm font-black text-slate-900 group-hover:text-sky-800">{c.title}</h2>
                <p className="mt-1 text-xs leading-6 text-slate-600">{c.desc}</p>
              </div>
              <span className="mt-3 inline-flex w-fit rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-bold text-white group-hover:bg-sky-800">
                {c.cta}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
