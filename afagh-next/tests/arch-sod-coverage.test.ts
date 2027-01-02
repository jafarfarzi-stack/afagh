/**
 * ════════════════════════════════════════════════════════════════════════
 *  گارد راچت جداسازی وظایف در چرخهٔ حیات برنامهٔ درسی (اقدام ۱ موج ۲)
 *
 *  چرا وجود دارد:
 *    ممیزی نشان داد تأییدکننده می‌تواند همان ارجاع‌دهنده باشد. موتور sod.ts
 *    و قفل‌های lifecycle.ts فقط وقتی ارزش دارند که کسی بعداً حذفشان نکند.
 *    این تست ایستا (بدون DB) می‌پند که:
 *      ۱) approveCurriculumAction پیش از HEAD_APPROVE، maker را از DRAFT_SUBMIT
 *         می‌خواند و assertNotSelfApproval را با زوج SUBMIT→APPROVE صدا می‌زند.
 *      ۲) publishCurriculumAction پیش از PUBLISH، maker را از HEAD_APPROVE
 *         می‌خواند و assertNotSelfApproval را با زوج APPROVE→PUBLISH صدا می‌زند.
 *      ۳) هر دو مسیر به‌صورت fail-closed در تراکنش قفل شده‌اند (فراخوانی داخل
 *         tx است، نه بعد از insert).
 * ════════════════════════════════════════════════════════════════════════
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const NEXT = process.cwd();
const LIFE = path.join(NEXT, 'src/app/admin/curriculum/actions/lifecycle.ts');
const SOD = path.join(NEXT, 'src/lib/sod.ts');

let pass = 0;
let fail = 0;
const ok = (cond: unknown, msg: string) => {
  if (cond) { pass++; console.log('  ✓ ' + msg); }
  else { fail++; console.error('  ✗ ' + msg); }
};

ok(existsSync(SOD), 'src/lib/sod.ts وجود دارد');
ok(existsSync(LIFE), 'lifecycle.ts وجود دارد');
const sod = existsSync(SOD) ? readFileSync(SOD, 'utf8') : '';
const src = existsSync(LIFE) ? readFileSync(LIFE, 'utf8') : '';

// ── ۱) موتور sod صادرات لازم را دارد ──
ok(/export function assertNotSelfApproval/.test(sod), 'sod.ts تابع assertNotSelfApproval را صادر می‌کند');
ok(/export const SOD_DUTIES/.test(sod), 'sod.ts کاتالوگ SOD_DUTIES را صادر می‌کند');
ok(/export class SodViolationError/.test(sod), 'sod.ts کلاس SodViolationError را صادر می‌کند');
ok(/CURRICULUM_SUBMIT,\s*SOD_DUTIES\.CURRICULUM_APPROVE/.test(sod) && /CURRICULUM_APPROVE,\s*SOD_DUTIES\.CURRICULUM_PUBLISH/.test(sod),
  'ماتریس تعارض هر دو زوج برنامهٔ درسی را ثبت کرده است');

// ── ۲) برش بدنهٔ هر اکشن برای بررسی موضعی ──
function fnBody(name: string): string {
  const start = src.indexOf(`export async function ${name}`);
  if (start < 0) return '';
  // تا شروع اکشن بعدی (یا انتهای فایل)
  const rest = src.slice(start + 1);
  const next = rest.search(/\nexport async function /);
  return next < 0 ? src.slice(start) : src.slice(start, start + 1 + next);
}

const approve = fnBody('approveCurriculumAction');
const publish = fnBody('publishCurriculumAction');

ok(approve.length > 0, 'بدنهٔ approveCurriculumAction یافت شد');
ok(publish.length > 0, 'بدنهٔ publishCurriculumAction یافت شد');

// ── ۳) قفل تأیید: maker از DRAFT_SUBMIT + زوج SUBMIT→APPROVE ──
ok(/approvalType,\s*'DRAFT_SUBMIT'/.test(approve),
  'approve: آخرین رویداد DRAFT_SUBMIT (ارجاع‌دهنده) را می‌خواند');
ok(/assertNotSelfApproval\s*\(\s*\{[\s\S]*?makerDuty:\s*SOD_DUTIES\.CURRICULUM_SUBMIT[\s\S]*?checkerDuty:\s*SOD_DUTIES\.CURRICULUM_APPROVE[\s\S]*?\}\s*\)/.test(approve),
  'approve: assertNotSelfApproval با زوج SUBMIT→APPROVE صدا زده می‌شود');
ok(/assertNotSelfApproval[\s\S]*?approvalType:\s*'HEAD_APPROVE'/.test(approve),
  'approve: قفل SOD پیش از ثبت HEAD_APPROVE (fail-closed در تراکنش) است');

// ── ۴) قفل انتشار: maker از HEAD_APPROVE + زوج APPROVE→PUBLISH ──
ok(/approvalType,\s*'HEAD_APPROVE'/.test(publish),
  'publish: آخرین رویداد HEAD_APPROVE (تأییدکننده) را می‌خواند');
ok(/assertNotSelfApproval\s*\(\s*\{[\s\S]*?makerDuty:\s*SOD_DUTIES\.CURRICULUM_APPROVE[\s\S]*?checkerDuty:\s*SOD_DUTIES\.CURRICULUM_PUBLISH[\s\S]*?\}\s*\)/.test(publish),
  'publish: assertNotSelfApproval با زوج APPROVE→PUBLISH صدا زده می‌شود');
ok(/assertNotSelfApproval[\s\S]*?approvalType:\s*'PUBLISH'/.test(publish),
  'publish: قفل SOD پیش از ثبت PUBLISH (fail-closed در تراکنش) است');

// ── ۵) import موتور در فایل ──
ok(/from '@\/lib\/sod'/.test(src), 'lifecycle.ts موتور sod را import می‌کند');
ok(/assertNotSelfApproval/.test(src), 'lifecycle.ts حداقل یک قفل SOD دارد');

// ── ۶) هیچ اکشن دیگری نباید HEAD_APPROVE را دور از قفل ثبت کند ──
const headApproveInserts = (src.match(/approvalType:\s*'HEAD_APPROVE'/g) ?? []).length;
ok(headApproveInserts === 1, `ثبت HEAD_APPROVE فقط در یک نقطه است (یافت شد: ${headApproveInserts})`);

console.log(`\n${fail === 0 ? '✅' : '❌'} arch-sod-coverage.test.ts — pass=${pass} fail=${fail}`);
process.exit(fail === 0 ? 0 : 1);
