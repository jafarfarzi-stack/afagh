import { NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { writeXlsx } from '@/lib/migration/xlsx';
import { ALLOWED } from '@/lib/online-exam-access';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const HEADERS = [
  'نوع سؤال', 'صورت سؤال', 'گزینه 1', 'گزینه 2', 'گزینه 3', 'گزینه 4',
  'پاسخ صحیح', 'پاسخ', 'تلورانس', 'جفت ها', 'ترتیب صحیح', 'بارم', 'نمره منفی',
  'سختی', 'برچسب ها', 'توضیح', 'وضعیت',
];

const SAMPLE = [
  [
    'چندگزینه ای', 'پایتخت ایران کدام است؟', 'تهران', 'اصفهان', 'شیراز', 'تبریز',
    'A', '', '', '', '', 2, 0, 2, 'جغرافیا', 'تهران پایتخت ایران است.', 'APPROVED',
  ],
  [
    'پاسخ کوتاه', 'واحد اندازه‌گیری نیرو در SI چیست؟', '', '', '', '',
    '', 'نیوتن|Newton', '', '', '', 1, 0, 1, 'فیزیک', '', 'DRAFT',
  ],
  [
    'جورکردن', 'هر کشور را به پایتخت آن وصل کنید', '', '', '', '',
    '', '', '', 'ایران=تهران;فرانسه=پاریس;ژاپن=توکیو', '', 3, 0, 2, 'جغرافیا', '', 'DRAFT',
  ],
  [
    'عددی', 'حاصل ۱۲ ضربدر ۳ چند است؟', '', '', '', '',
    '', '36', '0', '', '', 1, 0, 1, 'ریاضی', '', 'DRAFT',
  ],
];

/** قالب اکسل واردسازی بانک سؤال — همان ستون‌هایی که پارسر می‌شناسد. */
export async function GET() {
  // requireRole در صورت عدم مجوز redirect می‌کند؛ نباید داخل try/catch باشد
  // وگرنه خطای هدایت بلعیده شده و به‌جای ریدایرکت، 403 گیج‌کننده برگردانده می‌شود.
  await requireRole(ALLOWED);
  let buf: Buffer;
  try {
    buf = writeXlsx([{
      name: 'سوالات',
      rows: [HEADERS, ...SAMPLE],
      widths: [14, 46, 18, 18, 18, 18, 12, 26, 10, 40, 26, 8, 10, 8, 18, 30, 12],
    }]);
  } catch {
    return NextResponse.json({ ok: false, error: 'ساخت فایل قالب ناموفق بود.' }, { status: 500 });
  }
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="online-exam-question-bank-template.xlsx"',
      'Cache-Control': 'no-store',
    },
  });
}
