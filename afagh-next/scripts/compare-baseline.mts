#!/usr/bin/env tsx
/**
 * مقایسهٔ خروجی بنچمارک با baseline — دروازهٔ تشخیص رگرسیون در CI.
 *
 * نکتهٔ آماری: CV scale-invariant است و کندی ۱٪/۱۰٪ را نمیبیند؛ gate CV فقط کیفیت
 * اندازهگیری است. تشخیص رگرسیونها از مقایسهٔ mean/p50/p95 با baseline است.
 * مقایسهٔ dev↔runner تقریبی است؛ baseline فقط signal است و حالت warn-only پیشفرض است.
 *
 * اجرا:
 *   npm run bench:compare -- --current /tmp/current.json --metric mean --max-regression 10 --warn-only
 *   npm run bench:compare -- --strict        # رگرسیون → exit 1
 *
 * خروجی: 0 = بدون رگرسیون (یا حالت warn-only) · 1 = رگرسیون در حالت strict · 2 = ورودی نامعتبر (fail-closed).
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

type Metric = 'p50' | 'p95' | 'mean';
const METRICS: Metric[] = ['p50', 'p95', 'mean'];
type Row = { label: string; value: number; rawCv?: number };

const die = (message: string): never => {
  console.error(`❌ ${message}`);
  process.exit(2);
};

// ── پارس آرگومانها ────────────────────────────────────────────────────────
let baselinePath = 'benchmarks/baseline.json';
let currentPath = process.env.BENCH_OUT ?? '';
let metric: Metric = 'mean';
let maxRegression = 10;
let strict = false; // پیشفرض warn-only

const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const flag = argv[i];
  if (flag === '--warn-only') { strict = false; continue; }
  if (flag === '--strict') { strict = true; continue; }
  if (flag === '--baseline' || flag === '--current' || flag === '--metric' || flag === '--max-regression') {
    const value = argv[++i];
    if (!value || value.startsWith('--')) die(`مقدار ${flag} مشخص نشد.`);
    if (flag === '--baseline') baselinePath = value;
    else if (flag === '--current') currentPath = value;
    else if (flag === '--metric') {
      if (!METRICS.includes(value as Metric)) die(`--metric نامعتبر است: ${value} (مجاز: ${METRICS.join(', ')}).`);
      metric = value as Metric;
    } else {
      const n = Number(value);
      if (!Number.isFinite(n)) die(`--max-regression نامعتبر است: ${value}`);
      maxRegression = n;
    }
    continue;
  }
  die(`آرگومان ناشناخته: ${flag}`);
}
if (!currentPath) die('مسیر خروجی فعلی مشخص نشد: --current یا متغیر BENCH_OUT الزامی است.');

// ── خواندن fail-closed ────────────────────────────────────────────────────
function loadRows(path: string, role: string, positiveOnly: boolean): Row[] {
  if (!existsSync(path)) die(`فایل ${role} یافت نشد: ${resolve(path)}`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    die(`فایل ${role} JSON معتبر نیست: ${resolve(path)} (${error instanceof Error ? error.message : String(error)})`);
  }
  if (!Array.isArray(parsed) || parsed.length === 0) die(`فایل ${role} خالی یا آرایه نیست: ${resolve(path)}`);

  const seen = new Set<string>();
  return parsed.map((item: unknown, index: number) => {
    if (typeof item !== 'object' || item === null) die(`ردیف ${index} در فایل ${role} شیء نیست.`);
    const record = item as Record<string, unknown>;
    if (typeof record.label !== 'string' || record.label.trim() === '') {
      die(`ردیف ${index} در فایل ${role} فاقد label معتبر است.`);
    }
    if (seen.has(record.label)) die(`label تکراری در فایل ${role}: ${record.label}`);
    seen.add(record.label);
    const value = record[metric];
    if (typeof value !== 'number' || !Number.isFinite(value) || (positiveOnly && value <= 0)) {
      die(`مقدار ${metric} برای «${record.label}» در فایل ${role} نامعتبر است: ${String(value)}`);
    }
    const rawCv = typeof record.rawCv === 'number' && Number.isFinite(record.rawCv) ? record.rawCv : undefined;
    return { label: record.label, value, rawCv };
  });
}

const baselineRows = loadRows(baselinePath, 'baseline', true);
const currentRows = loadRows(currentPath, 'current', false);
const baselineByLabel = new Map(baselineRows.map(row => [row.label, row.value]));

// ── جدول مقایسه ───────────────────────────────────────────────────────────
const mode = strict ? 'strict' : 'warn-only';
console.log(`\n📊 مقایسهٔ بنچمارک — متریک: ${metric} · آستانهٔ رگرسیون: ${maxRegression}% · حالت: ${mode}`);
console.log(`   baseline: ${resolve(baselinePath)}`);
console.log(`   current : ${resolve(currentPath)}`);
console.log('');
console.log(`برچسب${' '.repeat(14)}baseline(ms)${' '.repeat(3)}current(ms)${' '.repeat(4)}تغییر٪     وضعیت`);
console.log('─'.repeat(76));

let regressions = 0;
let withoutBaseline = 0;
for (const row of currentRows) {
  const base = baselineByLabel.get(row.label);
  if (base === undefined) {
    withoutBaseline++;
    console.log(
      `${row.label.padEnd(20)}${'—'.padStart(13)}  ${row.value.toFixed(3).padStart(11)}  ${'—'.padStart(9)}   ⚠ بدون baseline`,
    );
    continue;
  }
  // کندی = مثبت؛ بهبود (منفی) مشکلی نیست.
  const change = ((row.value - base) / base) * 100;
  const regressed = change > maxRegression;
  if (regressed) regressions++;
  const status = regressed ? (strict ? '❌ رگرسیون' : '⚠ رگرسیون') : '✅';
  const pct = `${change >= 0 ? '+' : ''}${change.toFixed(2)}%`;
  console.log(
    `${row.label.padEnd(20)}${base.toFixed(3).padStart(13)}  ${row.value.toFixed(3).padStart(11)}  ${pct.padStart(9)}   ${status}`,
  );
}
console.log('─'.repeat(76));

const noisyRows = currentRows.filter(row => row.rawCv !== undefined && row.rawCv > 0.10);
if (noisyRows.length > 0) {
  console.log(`⚠ ${noisyRows.length} مورد: اندازهگیری فعلی پرنویز است؛ مقایسه ممکن است قابلاتکا نباشد (rawCv > 10%؛ تأثیری بر exit code ندارد).`);
}

if (withoutBaseline > 0) {
  console.log(`⚠ ${withoutBaseline} بنچمارک جدید بدون baseline یافت شد؛ از مقایسه صرفنظر شد (exit 0).`);
}
console.log(`خلاصه: ${regressions} رگرسیون · ${withoutBaseline} بدون baseline · حالت ${mode}`);
console.log(`ℹ مقایسه بر اساس ${metric} است، نه CV. مقایسهٔ dev↔runner تقریبی است؛ baseline فقط signal است و حالت warn-only پیشفرض است؛ CV کیفیت اندازهگیری است، رگرسیون با mean/p50 سنجیده میشود.`);

if (regressions === 0) process.exit(0);
if (strict) {
  console.error(`❌ ${regressions} رگرسیون بالای آستانهٔ ${maxRegression}% — دروازهٔ CI شکست خورد (exit 1).`);
  process.exit(1);
}
console.log(`⚠ هشدار: ${regressions} رگرسیون بالای آستانهٔ ${maxRegression}% ثبت شد، ولی حالت warn-only است (exit 0).`);
console.log('   برای شکست دادن CI از --strict استفاده کنید.');
process.exit(0);
