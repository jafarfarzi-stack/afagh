/**
 * ════════════════════════════════════════════════════════════════════════
 *  تست واحد موتور جداسازی وظایف (Separation of Duties — اقدام ۱ موج ۲)
 *
 *  موتور ناب است (بدون DB)؛ اینجا فقط رفتار ماتریس تعارض، قفل
 *  maker≠checker، سیاست fail-open برای maker نامعلوم و پیام فارسی بررسی
 *  می‌شود.
 * ════════════════════════════════════════════════════════════════════════
 */
import assert from 'node:assert/strict';
import {
  SOD_DUTIES,
  SOD_DUTY_LABELS,
  SodViolationError,
  assertNotSelfApproval,
  hasSodConflict,
} from '../src/lib/sod';

let pass = 0;
let fail = 0;
const ok = (cond: unknown, msg: string) => {
  if (cond) { pass++; console.log('  ✓ ' + msg); }
  else { fail++; console.error('  ✗ ' + msg); }
};

// ── ۱) ماتریس تعارض ──
ok(hasSodConflict(SOD_DUTIES.CURRICULUM_SUBMIT, SOD_DUTIES.CURRICULUM_APPROVE),
  'ارجاع→تأیید در ماتریس تعارض است');
ok(hasSodConflict(SOD_DUTIES.CURRICULUM_APPROVE, SOD_DUTIES.CURRICULUM_PUBLISH),
  'تأیید→انتشار در ماتریس تعارض است');
ok(hasSodConflict(SOD_DUTIES.CURRICULUM_APPROVE, SOD_DUTIES.CURRICULUM_SUBMIT),
  'تعارض متقارن است (جهت معکوس هم تعارض)');
ok(!hasSodConflict(SOD_DUTIES.CURRICULUM_SUBMIT, SOD_DUTIES.CURRICULUM_PUBLISH),
  'ارجاع→انتشار مستقیم تعارض نیست (دروازهٔ مستقل در میانه هست)');
ok(!hasSodConflict(SOD_DUTIES.CURRICULUM_APPROVE, SOD_DUTIES.CURRICULUM_APPROVE),
  'یک وظیفه با خودش تعارض ندارد');

// ── ۲) maker ≠ checker → عبور ──
{
  let threw = false;
  try {
    assertNotSelfApproval({
      makerDuty: SOD_DUTIES.CURRICULUM_SUBMIT,
      checkerDuty: SOD_DUTIES.CURRICULUM_APPROVE,
      makerUserId: 10,
      checkerUserId: 11,
      subject: 'نسخهٔ برنامهٔ درسی #7',
    });
  } catch { threw = true; }
  ok(!threw, 'کاربر متفاوت (maker=10، checker=11) بدون خطا عبور می‌کند');
}

// ── ۳) maker === checker → SodViolationError با پیام فارسی ──
{
  let err: unknown;
  try {
    assertNotSelfApproval({
      makerDuty: SOD_DUTIES.CURRICULUM_SUBMIT,
      checkerDuty: SOD_DUTIES.CURRICULUM_APPROVE,
      makerUserId: 10,
      checkerUserId: 10,
      subject: 'نسخهٔ برنامهٔ درسی #7',
    });
  } catch (e) { err = e; }
  ok(err instanceof SodViolationError, 'تأیید ارجاع‌دهندهٔ خود → SodViolationError');
  ok((err as SodViolationError)?.code === 'SOD_SELF_APPROVAL', 'کد خطا SOD_SELF_APPROVAL است');
  const msg = (err as Error)?.message ?? '';
  ok(msg.includes('تعارض منافع'), 'پیام خطا شامل «تعارض منافع» است');
  ok(msg.includes('نسخهٔ برنامهٔ درسی #7'), 'پیام خطا موضوع (subject) را نام می‌برد');
  ok(msg.includes('تأیید مدیرگروهی') && msg.includes('ارجاع به تأیید'),
    'پیام خطا هر دو وظیفه را به فارسی توضیح می‌دهد');
}

// ── ۴) انتشار توسط همان تأییدکننده → خطا ──
{
  let err: unknown;
  try {
    assertNotSelfApproval({
      makerDuty: SOD_DUTIES.CURRICULUM_APPROVE,
      checkerDuty: SOD_DUTIES.CURRICULUM_PUBLISH,
      makerUserId: 5,
      checkerUserId: 5,
      subject: 'نسخهٔ برنامهٔ درسی #9',
    });
  } catch (e) { err = e; }
  ok(err instanceof SodViolationError, 'انتشار توسط همان تأییدکننده → SodViolationError');
  ok(((err as Error)?.message ?? '').includes('انتشار نهایی'), 'پیام خطا «انتشار نهایی» را نام می‌برد');
}

// ── ۵) maker نامعلوم (دادهٔ قدیمی) → fail-open با هشدار ──
{
  const origWarn = console.warn;
  const warnings: string[] = [];
  console.warn = (...a: unknown[]) => { warnings.push(a.map(String).join(' ')); };
  let threw = false;
  try {
    assertNotSelfApproval({
      makerDuty: SOD_DUTIES.CURRICULUM_SUBMIT,
      checkerDuty: SOD_DUTIES.CURRICULUM_APPROVE,
      makerUserId: null,
      checkerUserId: 10,
      subject: 'نسخهٔ قدیمی #3',
    });
    assertNotSelfApproval({
      makerDuty: SOD_DUTIES.CURRICULUM_SUBMIT,
      checkerDuty: SOD_DUTIES.CURRICULUM_APPROVE,
      makerUserId: undefined,
      checkerUserId: 10,
      subject: 'نسخهٔ قدیمی #4',
    });
  } catch { threw = true; } finally { console.warn = origWarn; }
  ok(!threw, 'maker نامعلوم (null/undefined) چک را باز می‌گذارد (fail-open دادهٔ قدیمی)');
  ok(warnings.length === 2 && warnings.every((w) => w.includes('[SOD]')),
    'برای هر مورد maker نامعلوم هشدار [SOD] ثبت می‌شود');
}

// ── ۶) زوج وظایف ثبت‌نشده در ماتریس → خطای پیکربندی ──
{
  let err: unknown;
  try {
    assertNotSelfApproval({
      makerDuty: SOD_DUTIES.CURRICULUM_SUBMIT,
      checkerDuty: SOD_DUTIES.CURRICULUM_PUBLISH,
      makerUserId: 1,
      checkerUserId: 2,
      subject: 'x',
    });
  } catch (e) { err = e; }
  ok(err instanceof Error && !(err instanceof SodViolationError) && err.message.includes('پیکربندی SOD'),
    'زوج وظایف خارج از ماتریس → خطای پیکربندی (نه تعارض منافع)');
}

// ── ۷) هر duty در برچسب فارسی خودش تعریف شده ──
{
  ok(Object.values(SOD_DUTIES).every((d) => typeof SOD_DUTY_LABELS[d] === 'string' && SOD_DUTY_LABELS[d].length > 0),
    'هر سه وظیفه برچسب فارسی دارند');
}

console.log(`\n${fail === 0 ? '✅' : '❌'} sod.test.ts — pass=${pass} fail=${fail}`);
process.exit(fail === 0 ? 0 : 1);
