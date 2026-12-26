/**
 * Architecture guard — F-P1-4 gradual `!important` reduction & CI ceiling.
 *
 * Baseline: 883 occurrences in src/app/globals.css. Duplicate dark override
 * rules were merged into grouped selector lists (no computed style change),
 * reaching 801. Print-studio isolation rules (commits 4ba1810c..dfa35b7e) added
 * 44 justified `@media print` / `.prof-week-print` declarations, bringing the
 * measured count to 845; screen CSS was not relaxed. New `!important`
 * declarations must be justified and added only with an explicit ceiling bump.
 *
 * Also guards W3C SC 2.4.11 focus-not-obscured scroll padding.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const css = fs.readFileSync(path.join(ROOT, 'src/app/globals.css'), 'utf8');

const CEILING = 845; // 883 → 801 (F-P1-4 screen CSS), then 845 with print-studio isolation
let pass = 0, fail = 0;
const ok = (cond: boolean, label: string, detail = '') => {
  if (cond) { pass++; console.log('  ✓', label); }
  else { fail++; console.error('  ✗', label, detail ? `\n      ${detail}` : ''); }
};

const count = (css.match(/!important/g) ?? []).length;
ok(count <= CEILING, `تعداد !important در globals.css ≤ ${CEILING} (پایه: ۸۸۳؛ فعلی: ${count})`);

const comments = css.match(/\/\*[\s\S]*?\*\//g) ?? [];
const badComments = comments.filter(c => c.includes('!important'));
ok(badComments.length === 0, 'هیچ !important داخل کامنت‌های CSS وجود ندارد',
  `count=${badComments.length}`);

// SC 2.4.11: scroll-padding-top inside @media screen, without !important
const screenBlock = /@media\s+screen\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
ok(/html\s*\{\s*scroll-padding-top:\s*calc\(var\(--app-header-h,\s*6\.5rem\)\s*\+\s*0\.5rem\)\s*;\s*\}/.test(screenBlock)
  && !/scroll-padding[^;]*!important/.test(css),
  'SC 2.4.11: scroll-padding-top وابسته به --app-header-h داخل @media screen و بدون !important');

console.log(`\n${pass} assertions passed ✓ (${fail} failed)`);
if (fail > 0) process.exit(1);
