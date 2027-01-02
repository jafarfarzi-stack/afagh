/**
 * تست برنامه‌ریزی برش سؤال از روی هندسهٔ PDF:
 *     npx tsx tests/exam-pdf-crop-layout.test.ts
 *
 * سناریوهای کلیدی: ستون شمارهٔ راست شناخته شود، آیتم شبیه شماره در متن گزینه
 * فریب ندهد، بازهٔ هر سؤال بین دو شمارهٔ بعدی باشد، و سؤالِ شکسته بین دو صفحه
 * یک برش اضافیِ سرصفحهٔ صفحهٔ بعد بگیرد.
 */
import {
  parseBareNumber,
  detectNumberAnchors,
  planQuestionCrops,
  type PdfGeometry,
  type PdfPageGeometry,
} from '../src/lib/exam-pdf-layout.ts';

let pass = 0;
let fail = 0;
const ok = (cond: boolean, name: string, extra = ''): void => {
  if (cond) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.error(`  ✗ ${name}${extra ? ` — ${extra}` : ''}`); }
};

const page = (n: number, items: any[]): PdfPageGeometry => ({ pageNumber: n, width: 595, height: 842, items });
const numItem = (num: string, y: number, x = 561): any => ({ str: num, x, y, width: 12, height: 11 });
const textItem = (str: string, y: number, x = 60, width = 300): any => ({ str, x, y, width, height: 12 });

// ── parseBareNumber ──
ok(parseBareNumber('17') === 17, 'عدد لاتین تنها');
ok(parseBareNumber('۱۷') === 17, 'عدد فارسی تنها');
ok(parseBareNumber('3).') === 3, 'عدد با جداکننده');
ok(parseBareNumber('2bcd1a1ba2') === null, 'آیتم چسبیده به متن، شمارهٔ تنها نیست');
ok(parseBareNumber('1402') === null, 'عدد ۴رقمی (کد ترم) شمارهٔ سؤال نیست');

// ── سند تک‌صفحه‌ای ──
const onePage: PdfGeometry = {
  pages: [page(1, [
    textItem('عنوان آزمون', 790, 200, 120),
    numItem('1', 700), textItem('صورت سؤال یک', 700), textItem('گزینه الف', 678),
    numItem('2', 620), textItem('صورت سؤال دو', 620), textItem('گزینه ب', 598),
    numItem('3', 540), textItem('صورت سؤال سه', 540),
    // آیتم فریب‌دهنده در ستون متن (مثل مورد واقعی 2bcd1a1ba2)
    textItem('2bcd1a1ba2', 526, 106, 90),
    // شمارهٔ صفحه در مرکز — خوشهٔ جدا و کم‌عضو
    numItem('1', 30, 290),
  ])],
};

const anchors = detectNumberAnchors(onePage);
ok(anchors.length === 3, `فقط ۳ شمارهٔ ستون راست (نه شمارهٔ صفحه/متن)، got=${anchors.length}`);
ok(anchors.map(a => a.sourceNumber).join(',') === '1,2,3', 'ترتیب شماره‌ها از بالا به پایین');

const plan = planQuestionCrops(onePage)!;
ok(!!plan && plan.plans.length === 3, 'برنامهٔ برش برای ۳ سؤال ساخته شد');
const [p1, p2, p3] = plan.plans;
ok(p1!.number === 1 && p1!.crops.length === 1, 'سؤال ۱ یک برش دارد');
// برش سؤال ۱ باید بین بالای شمارهٔ ۱ و بالای شمارهٔ ۲ باشد.
const r1 = p1!.crops[0]!.rect;
ok(r1.y2 > 700 && r1.y1 > 620 && r1.y1 < 640, `بازهٔ عمودی سؤال ۱ درست است [${r1.y1.toFixed(0)},${r1.y2.toFixed(0)}]`);
ok(r1.x1 < 60 && r1.x2 > 560, 'برش عرض محتوا را پوشش می‌دهد (شامل ناحیهٔ شماره برای ماسک)');
// سؤال آخر تا پایین محتوا ادامه می‌یابد.
const r3 = p3!.crops[0]!.rect;
ok(r3.y1 < 200 && r3.y2 > 540, `سؤال آخر تا پایین صفحه برش می‌خورد y1=${r3.y1.toFixed(0)}`);
// ماسک شماره برای هر ۳ شماره وجود دارد.
ok(plan.anchors.length === 3 && plan.anchors.every(a => a.maskRect.x2 > a.maskRect.x1), 'ماسک هر شماره تعریف شده است');

// ── سؤال شکسته بین دو صفحه ──
const twoPages: PdfGeometry = {
  pages: [
    page(1, [
      numItem('12', 120), textItem('شروع سؤال دوازدهم', 120),
      numItem('13', 60), textItem('سؤال سیزدهم نزدیک پایین', 60), textItem('ادامهٔ سیزدهم', 44),
    ]),
    page(2, [
      textItem('ادامهٔ صورت سیزدهم در صفحهٔ بعد', 828, 60, 360),
      numItem('14', 800), textItem('سؤال چهاردهم', 800),
      numItem('15', 720), textItem('سؤال پانزدهم', 720),
    ]),
  ],
};
const plan2 = planQuestionCrops(twoPages)!;
// شماره‌های منبع ۱۲،۱۳،۱۴،۱۵ اند ولی شمارهٔ نمایشی عمداً ترتیبی ۱..۴ است.
const q13 = plan2.plans[1]!; // منبع ۱۳ — سؤالی که به صفحهٔ ۲ سرازیر شده
const q14 = plan2.plans[2]!; // منبع ۱۴
ok(q13.number === 2 && q14.number === 3, 'شمارهٔ نمایشی ترتیبی است (نه شمارهٔ خراب/متفاوت منبع)');
ok(q13.crops.length === 2, `سؤال دوم که به صفحهٔ ۲ سرازیر شده دو برش دارد، got=${q13.crops.length}`);
ok(q13.crops[0]!.page === 1 && q13.crops[1]!.page === 2, 'برش‌ها به‌ترتیب صفحهٔ ۱ و ۲ هستند');
const head = q13.crops[1]!.rect;
ok(head.y2 > 830 && head.y1 > 815, `برش سرصفحهٔ صفحهٔ ۲ فقط ناحیهٔ خط ادامه است [${head.y1.toFixed(0)},${head.y2.toFixed(0)}]`);
// سؤال ۱۴ فقط یک برش در صفحهٔ ۲ دارد (سرصفحهٔ بالای آن به سؤال قبلی تعلق گرفت).
ok(q14.crops.length === 1 && q14.crops[0]!.page === 2, 'سؤال بعدی یک برش در صفحهٔ ۲ دارد');

// ── بدون ستون شماره ──
const noAnchors: PdfGeometry = { pages: [page(1, [textItem('فقط متن بدون شمارهٔ ستونی', 700)])] };
ok(planQuestionCrops(noAnchors) === null, 'در نبود ستون شماره، null تا fallback تمام‌صفحه استفاده شود');

console.log(`\nنتیجه: ${pass} قبول / ${fail} رد`);
if (fail > 0) process.exit(1);
