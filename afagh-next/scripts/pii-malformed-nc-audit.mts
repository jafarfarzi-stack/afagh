#!/usr/bin/env node
/**
 * ══════════════════════════════════════════════════════════════════════
 *  ممیزی read-only کدهای ملی ناسالم در کل دیتابیس (همهٔ دانشگاه‌ها)
 *  ────────────────────────────────────────────────────────────────────
 *  در انتقال دادهٔ اولیه بعضی کدهای ملی درست منتقل نشده‌اند: صفرِ
 *  ابتدایی حذف شده (طول < ۱۰) یا مقدار حاوی حرف/نماد است. این اسکریپت
 *  **هیچ چیزی نمی‌نویسد**؛ فقط می‌خواند و طبقه‌بندی می‌کند:
 *    EMPTY  خالی/NULL        ALPHA  حاوی کاراکتر غیررقمی (پس از تبدیل ارقام فارسی/عربی)
 *    SHORT  همه‌رقمی ولی <۱۰ رقم (کاندید صفرِ حذف‌شده)
 *    LONG   همه‌رقمی ولی >۱۰ رقم
 *    VALID  دقیقاً ۱۰ رقم
 *  مقدار مبنای بررسی: رمزگشایی Enc اول، وگرنه ستون خام.
 *  همچنین: ناهمخوانی raw↔Enc و برخوردِ احتمالی پس از صفرپدکردن (lpad تا ۱۰ رقم).
 *  هیچ مقدار کامل PII چاپ نمی‌شود (فقط id + دانشگاه + طول + ماسکِ ابتدا/انتها).
 *
 *  اجرا (داخل کانتینر app، مثل backfill):
 *    npx tsx scripts/pii-malformed-nc-audit.mts [--db <url>] [--table users]
 * ══════════════════════════════════════════════════════════════════════
 */
import pg from 'pg';
import { decryptPii } from '../src/lib/pii';

const { Pool } = pg;

type FieldSpec = { raw: string; enc: string; uni?: string };
type TableSpec = { table: string; fields: FieldSpec[] };

const TABLES: TableSpec[] = [
  { table: 'users', fields: [{ raw: 'nationalCode', enc: 'nationalCodeEnc', uni: 'universityId' }] },
  { table: 'persons', fields: [{ raw: 'canonicalNationalCode', enc: 'canonicalNationalCodeEnc' }] },
  { table: 'person_source_identities', fields: [{ raw: 'sourceNationalCode', enc: 'sourceNationalCodeEnc' }] },
  {
    table: 'identity_resolution_reviews',
    fields: [
      { raw: 'sourceNationalCode', enc: 'sourceNationalCodeEnc' },
      { raw: 'candidateNationalCode', enc: 'candidateNationalCodeEnc' },
    ],
  },
  { table: 'sanjesh_file_rows', fields: [{ raw: 'nationalCode', enc: 'nationalCodeEnc' }] },
  { table: 'admissions_staging', fields: [{ raw: 'nationalCode', enc: 'nationalCodeEnc', uni: 'universityId' }] },
];

const BATCH = 1000;
const MAX_PRINT_PER_CLASS = 100;

/** شناسهٔ امن SQL (نام جدول/ستون فقط از فهرست ثابت بالا می‌آید) */
const qi = (ident: string) => `"${ident.replace(/"/g, '""')}"`;

function parseArgs(argv: string[]): { table: string | null; db: string | null; help: boolean } {
  const out = { table: null as string | null, db: null as string | null, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--table') out.table = argv[++i] ?? null;
    else if (a === '--db') out.db = argv[++i] ?? null;
  }
  return out;
}

const USAGE = `استفاده:
  npx tsx scripts/pii-malformed-nc-audit.mts [--db <url> | DATABASE_URL] [--table <name>]
فقط خواندن — هیچ نوشتن/اصلاحی انجام نمی‌شود.`;

/** ارقام فارسی/عربی → انگلیسی، حذف فاصله و خط‌تیرهٔ پیرامونی */
function toEnDigits(v: string): string {
  return v
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .trim();
}

type NcClass = 'EMPTY' | 'ALPHA' | 'SHORT' | 'LONG' | 'VALID';

function classify(v: string): NcClass {
  const s = toEnDigits(v);
  if (!s) return 'EMPTY';
  if (!/^\d+$/.test(s)) return 'ALPHA';
  if (s.length < 10) return 'SHORT';
  if (s.length > 10) return 'LONG';
  return 'VALID';
}

const mask = (v: string): string => {
  const s = toEnDigits(v);
  if (s.length <= 4) return `«${s.length} کاراکتر»`;
  return `${s.slice(0, 2)}…${s.slice(-2)} (طول ${s.length})`;
};

type Row = { id: number; uni: number | null; raw: string | null; enc: string | null };

async function auditField(pool: InstanceType<typeof Pool>, spec: TableSpec, field: FieldSpec): Promise<number> {
  const uniSel = field.uni ? `${qi(field.uni)} AS uni` : 'NULL::int AS uni';
  const counts: Record<NcClass, number> = { EMPTY: 0, ALPHA: 0, SHORT: 0, LONG: 0, VALID: 0 };
  const printed: Record<string, number> = {};
  let mismatch = 0;
  let total = 0;
  const validValues = new Set<string>();
  const shorts: { id: number; uni: number | null; v: string }[] = [];

  let lastId = 0;
  for (;;) {
    const rows = (await pool.query(
      `SELECT "id", ${uniSel}, ${qi(field.raw)} AS raw, ${qi(field.enc)} AS enc
       FROM ${qi(spec.table)} WHERE "id" > $1 ORDER BY "id" LIMIT ${BATCH}`,
      [lastId],
    )).rows as Row[];
    if (!rows.length) break;

    for (const r of rows) {
      lastId = r.id;
      total++;
      let decoded = '';
      try {
        decoded = decryptPii(r.enc);
      } catch {
        decoded = '';
        console.error(`  ✗ ردیف id=${r.id} در ${spec.table}: رمزگشایی Enc ناموفق (fail-closed)`);
      }
      const rawNorm = r.raw == null ? '' : toEnDigits(String(r.raw));
      const value = decoded || String(r.raw ?? '');
      if (decoded && rawNorm && toEnDigits(decoded) !== rawNorm) mismatch++;

      const cls = classify(value);
      counts[cls]++;
      if (cls === 'VALID') validValues.add(toEnDigits(value));
      if (cls === 'SHORT') shorts.push({ id: r.id, uni: r.uni, v: toEnDigits(value) });
      if (cls !== 'VALID') {
        printed[cls] = (printed[cls] ?? 0) + 1;
        if (printed[cls] <= MAX_PRINT_PER_CLASS) {
          console.log(
            `  • ${cls} id=${r.id}${field.uni ? ` universityId=${r.uni ?? '—'}` : ''} مقدار=${mask(value)}${r.raw && decoded && toEnDigits(decoded) !== rawNorm ? ' [raw≠Enc]' : ''}`,
          );
        }
      }
    }
  }

  console.log(
    `— ${spec.table}.${field.raw}: جمع ${total} | VALID=${counts.VALID} EMPTY=${counts.EMPTY} ALPHA=${counts.ALPHA} SHORT=${counts.SHORT} LONG=${counts.LONG} | raw≠Enc=${mismatch}`,
  );

  // برخورد صفرپد: آیا SHORT پس از lpad با یک کد معتبر موجود یکی می‌شود؟
  const collisions = shorts.filter((s) => validValues.has(s.v.padStart(10, '0')));
  if (shorts.length) {
    console.log(
      `  ⚠ SHORTها: ${shorts.length} ردیف — پس از صفرپدکردن با کد معتبر موجود برخورد می‌کنند: ${collisions.length}` +
        (collisions.length ? ` (نمونه idها: ${collisions.slice(0, 10).map((c) => c.id).join(', ')})` : ''),
    );
  }
  return counts.ALPHA + counts.SHORT + counts.LONG + counts.EMPTY;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) { console.log(USAGE); return; }

  const dbUrl = args.db || process.env.DATABASE_URL || '';
  if (!dbUrl) {
    console.error('DATABASE_URL تنظیم نشده و --db داده نشده است — بدون آن اجرا نمی‌شود.');
    process.exit(2);
  }
  if (args.table && !TABLES.some((t) => t.table === args.table)) {
    console.error(`جدول «${args.table}» در فهرست نیست: ${TABLES.map((t) => t.table).join(', ')}`);
    process.exit(2);
  }

  const pool = new Pool({ connectionString: dbUrl, max: 5 });
  const specs = args.table ? TABLES.filter((t) => t.table === args.table) : TABLES;
  console.log('[nc-audit] حالت: READ-ONLY — همهٔ دانشگاه‌ها');
  let malformed = 0;
  try {
    for (const spec of specs) {
      for (const field of spec.fields) {
        malformed += await auditField(pool, spec, field);
      }
    }
  } finally {
    await pool.end();
  }
  console.log(`[nc-audit] پایان — جمع ناسالم‌ها: ${malformed}`);
}

main().catch((e) => {
  console.error('[nc-audit] خطای اجرا:', e instanceof Error ? e.message : String(e));
  process.exit(1);
});
