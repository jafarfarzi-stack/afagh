/**
 * نگهبان تطبیق نرخ حق‌التدریس — مستقیماً روی کد واقعی اجرا می‌شود:
 *     npx tsx tests/payroll-rate-match.test.ts
 *
 * چرا مهم است: نگارش «مرتبه»/«مدرک» در پروندهٔ استاد و در جدول نرخ مصوب یکی
 * نیست («دکتری تخصصی» در برابر «دکتری تخصصی (Ph.D.)» و «استاديار» با ی عربی).
 * اگر تطبیق دقیق باشد، این اساتید نرخ صفر می‌گیرند و مبلغ حق‌التدریس آن‌ها صفر می‌شود.
 */
import { normalizeRateKey, pickTeachingRate, type TeachingRateLike } from '../src/lib/rate-match.ts';

let pass = 0;
let fail = 0;
const eq = (name: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { pass++; console.log(`  ✓ ${name}`); }
  else { fail++; console.error(`  ✗ ${name}\n      got:  ${JSON.stringify(got)}\n      want: ${JSON.stringify(want)}`); }
};

console.log('\n۱) نرمال‌سازی کلید نرخ');
eq('«دکتری تخصصی (Ph.D.)» ≡ «دکتری تخصصی»',
  normalizeRateKey('دکتری تخصصی (Ph.D.)'), normalizeRateKey('دکتری تخصصی'));
eq('«استاديار» (ی عربی) ≡ «استادیار»',
  normalizeRateKey('استاديار'), normalizeRateKey('استادیار'));
eq('نیم‌فاصله و فاصله حذف می‌شوند',
  normalizeRateKey('کارشناسی ارشد'), normalizeRateKey('کارشناسی‌ارشد'));
eq('مقدار تهی کلید خالی می‌دهد', normalizeRateKey(null), '');

console.log('\n۲) انتخاب نرخ: تطبیق دقیق');
const rates: TeachingRateLike[] = [
  { id: 1, academicRank: 'مربی', degree: 'کارشناسی ارشد', academicBase: null, effectiveYear: 1405, baseRatePerUnit: '25000000' },
  { id: 2, academicRank: 'مربی', degree: 'کارشناسی ارشد', academicBase: '1', effectiveYear: 1405, baseRatePerUnit: '26000000' },
  { id: 3, academicRank: 'استادیار', degree: 'دکتری تخصصی (Ph.D.)', academicBase: null, effectiveYear: 1405, baseRatePerUnit: '38000000' },
  { id: 4, academicRank: 'دانشیار', degree: 'دکتری تخصصی (Ph.D.)', academicBase: null, effectiveYear: 1405, baseRatePerUnit: '49000000' },
  { id: 5, academicRank: 'استاد تمام', degree: 'دکتری تخصصی (Ph.D.)', academicBase: null, effectiveYear: 1406, baseRatePerUnit: '99000000' },
];
const ctx = { rank: 'مربی', degree: 'کارشناسی ارشد', base: '1', fiscalYear: 1405 };
eq('تطبیق دقیق، سطر پایه‌دار را برمی‌گزیند', pickTeachingRate(rates, ctx)?.id, 2);
eq('بدون پایه، سطر عمومی برنده است',
  pickTeachingRate(rates, { ...ctx, base: null })?.id, 1);

console.log('\n۳) انتخاب نرخ: تطبیق نرمال‌شده');
eq('«دکتری تخصصی» پرونده با «دکتری تخصصی (Ph.D.)» جدول تطبیق می‌کند',
  pickTeachingRate(rates, { rank: 'استادیار', degree: 'دکتری تخصصی', base: '1', fiscalYear: 1405 })?.id, 3);
eq('ی عربی در مرتبه هم مشکلی ندارد',
  pickTeachingRate(rates, { rank: 'استاديار', degree: 'دکتری تخصصي', base: '5', fiscalYear: 1405 })?.id, 3);
eq('نرخ سالِ آینده در سال جاری استفاده نمی‌شود',
  pickTeachingRate(rates, { rank: 'استاد تمام', degree: 'دکتری تخصصی', base: null, fiscalYear: 1405 }), null);
eq('در سال ۱۴۰۶ نرخ سال ۱۴۰۶ برنده است',
  pickTeachingRate(rates, { rank: 'استاد تمام', degree: 'دکتری تخصصی', base: null, fiscalYear: 1406 })?.id, 5);

console.log('\n۴) fallback مرتبه برای پرونده‌های قدیمی');
eq('مدرک قدیمی («تربیت بدنی») با fallback مرتبه نرخ می‌گیرد',
  pickTeachingRate(rates, { rank: 'مربی', degree: 'تربیت بدنی', base: '1', fiscalYear: 1405 })?.id, 1);
eq('مرتبهٔ ناشناخته نرخی نمی‌گیرد',
  pickTeachingRate(rates, { rank: 'کارشناس', degree: 'مکانیک', base: '1', fiscalYear: 1405 }), null);
eq('بدون مرتبه، هیچ نرخی انتخاب نمی‌شود',
  pickTeachingRate(rates, { rank: null, degree: 'کارشناسی ارشد', base: '1', fiscalYear: 1405 }), null);
eq('سطرِ پایه‌دار در fallback مرتبه استفاده نمی‌شود',
  pickTeachingRate(rates, { rank: 'مربی', degree: null, base: '3', fiscalYear: 1405 })?.id, 1);

console.log('\n۵) دفاع‌ها');
eq('جدول خالی → null', pickTeachingRate([], ctx), null);
eq('سال مالی ۰ → فقط سطر بدون سال مؤثر',
  pickTeachingRate([{ id: 9, academicRank: 'مربی', degree: 'کارشناسی ارشد', academicBase: null, effectiveYear: null, baseRatePerUnit: '1' }],
    { rank: 'مربی', degree: 'کارشناسی ارشد', base: null, fiscalYear: 0 })?.id, 9);

console.log(`\nنتیجه: ${pass} موفق، ${fail} ناموفق`);
process.exit(fail === 0 ? 0 : 1);
