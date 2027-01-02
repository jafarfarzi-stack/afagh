/**
 * ════════════════════════════════════════════════════════════════════════
 *  گارد حاکمیت طراحی (اقدام ۴ موج ۲ — راچت)
 *
 *  چرا وجود دارد:
 *    ممیزی: ۶۲۹ `!important` در globals.css، ۷۷ در TSX/TS، توکن‌های
 *    DESIGN-SYSTEM بلااستعمال و رنگ خام در مؤلفه‌های مشترک. این تست سه راچت
 *    می‌گذارد تا اوضاع فقط بهتر شود، هرگز بدتر نه:
 *      ۱) توکن‌ها وارد اپ شده باشند (src/styles/tokens.css + import در globals.css)
 *      ۲) شمار `!important` بالاتر از سقف فعلی نرود
 *      ۳) رنگ خام در مؤلفه‌های مشترک (src/components) بیشتر از استثناهای
 *         مستند نشود (خروجی Word/چاپ رنگ لفظی می‌خواهند — مجاز و مستند)
 *    کاهش‌ها بعداً سقف را پایین می‌آورند (فقط عدد را کم کنید).
 *  بدون نیاز به DB/Redis.
 * ════════════════════════════════════════════════════════════════════════
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const NEXT = process.cwd();
const SRC = path.join(NEXT, 'src');

let pass = 0;
let fail = 0;
const ok = (cond: unknown, msg: string) => {
  if (cond) { pass++; console.log('  ✓ ' + msg); }
  else { fail++; console.error('  ✗ ' + msg); }
};

function walk(dir: string, ext: string[], acc: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, ext, acc);
    else if (ext.some((x) => e.name.endsWith(x))) acc.push(full);
  }
  return acc;
}

const countIn = (files: string[], re: RegExp): number =>
  files.reduce((n, f) => n + (readFileSync(f, 'utf8').match(re)?.length ?? 0), 0);

// ── ۱) توکن‌ها وارد اپ شده‌اند ──
const tokensPath = path.join(SRC, 'styles/tokens.css');
ok(existsSync(tokensPath), 'src/styles/tokens.css موجود است');
const globals = readFileSync(path.join(SRC, 'app/globals.css'), 'utf8');
ok(/^@import\s+'\.\.\/styles\/tokens\.css';/m.test(globals),
  'globals.css توکن‌ها را پیش از همهٔ قاعده‌ها import می‌کند');
// گارد حذف تصادفی توکن‌های کلیدی
const tokens = existsSync(tokensPath) ? readFileSync(tokensPath, 'utf8') : '';
for (const t of ['--surface:', '--primary:', '--danger:', '--text-muted:', '.dark,']) {
  ok(tokens.includes(t), `توکن کلیدی «${t}» در tokens.css هست`);
}

// ── ۲) راچت !important (سقف = شمار وقوع با همان روش تست، 2027-01-02) ──
//    globals.css ۶۲۹ → ۶۰۶ (اقدام ۴ فاز ۲: حذف ۲۳ مورد از نگاشت پایه و ۳ استثنای دارک).
//    کاهش‌ها ⇢ سقف را پایین بیاورید.
const CSS_IMPORTANT_CAP = 615;
const TSX_IMPORTANT_CAP = 77;
const cssFiles = walk(SRC, ['.css']);
const tsxFiles = walk(SRC, ['.tsx', '.ts']);
const cssImportant = countIn(cssFiles, /!important/g);
const tsxImportant = countIn(tsxFiles, /!important/g);
ok(cssImportant <= CSS_IMPORTANT_CAP,
  `!important در CSS: ${cssImportant} ≤ سقف ${CSS_IMPORTANT_CAP} (کاهش ⇢ سقف را پایین بیاورید)`);
ok(tsxImportant <= TSX_IMPORTANT_CAP,
  `!important در TSX/TS: ${tsxImportant} ≤ سقف ${TSX_IMPORTANT_CAP}`);

// ── ۲.۵) پذیرش توکن در نگاشت تم (اقدام ۴ فاز ۲ — راچت رو به بالا) ──
//    نقش‌های پس‌زمینه/متن/مرز باید از توکن‌های معنایی بخوانند تا مقدار روشن و
//    تیره فقط در tokens.css تعریف شود؛ تعریف تکراری در بلوک .dark ممنوع است.
for (const alias of [
  '--bg-primary: var(--surface)',
  '--bg-secondary: var(--surface-raised)',
  '--bg-tertiary: var(--surface-sunken)',
  '--bg-muted: var(--surface-muted)',
  '--t-800: var(--text)',
  '--t-400: var(--text-muted)',
  '--t-500: var(--text-muted)',
  '--b-300: var(--border-strong)',
]) {
  ok(globals.includes(alias), `نگاشت تم به توکن: «${alias}»`);
}
const darkBlock = globals.match(/\.dark\s*\{[^}]*\}/)?.[0] ?? '';
ok(darkBlock.length > 0 && !/--bg-primary\s*:/.test(darkBlock),
  'بلوک .dark دیگر مقدار --bg-* را تکرار نمی‌کند (از توکن resolve می‌شود)');
// نگاشت پایهٔ یوتیلیتی‌ها نباید اولویت اجباری داشته باشد (ترتیب منبع کافی است)
for (const sel of [
  '.bg-white { background-color: var(--bg-secondary); }',
  '.text-slate-800 { color: var(--t-800); }',
  '.border-slate-200 { border-color: var(--b-200); }',
]) {
  ok(globals.includes(sel), `نگاشت پایه بدون اولویت اجباری: «${sel}»`);
}

// ── ۳) راچت رنگ خام در مؤلفه‌های مشترک ──
//    استثناهای مستند: خروجی Word (رنگ لفظی لازم است)، کروم ابزار چاپ، کارت چاپی،
//    و یک اشارهٔ رنگ در کامنت PanelHero. پذیرش توکن در مؤلفه‌ها فاز بعدی اقدام ۴ است؛
//    این راچت تضمین می‌کند وضعیت بدتر نشود.
const HEX_RE = /#[0-9a-fA-F]{3,8}\b/g;
const componentFiles = walk(path.join(SRC, 'components'), ['.tsx', '.ts']);
const RAW_HEX_CAP = 9;
const rawHex = countIn(componentFiles, HEX_RE);
ok(rawHex <= RAW_HEX_CAP,
  `رنگ خام در src/components: ${rawHex} ≤ سقف ${RAW_HEX_CAP} ` +
  `(استثناهای مجاز: ExportWordButton/Word، PrintStudio/کروم چاپ، StudentCardView/کارت چاپی، PanelHero/کامنت)`);

// ── ۴) کلاس‌های مشترک ds-* از توکن‌ها در دسترس کل اپ باشند ──
ok(/\.ds-card\s*\{/.test(tokens) && /\.ds-table\s*\{/.test(tokens) && /\.ds-badge\s*\{/.test(tokens),
  'کلاس‌های مشترک ds-card/ds-table/ds-badge از tokens.css بارگذاری می‌شوند (مصرف تدریجی به‌جای UI دستی)');

console.log(`\nنتیجه: ${pass} موفق، ${fail} ناموفق`);
if (fail > 0) process.exit(1);
