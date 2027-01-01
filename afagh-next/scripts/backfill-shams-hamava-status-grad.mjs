#!/usr/bin/env node
/**
 * بک‌فیل وضعیت/کد وضعیت منبع/تاریخ فارغ‌التحصیلی دانشجویان شمس (هماوا) از منبع خام.
 *
 * منبع: خروجی JSON استخراج‌شده از بکاپ SQL Server هماوا
 *   (Education.Students + Education.StudentStatuses + Education.GraduatedStudents)
 *   فایل: shams_src_students.json (آرایه JSON با کلید StudentNumber,...)
 *
 * چه می‌کند (فقط فیلدهای خالی/قابل‌بهبود، idempotent):
 *   1) samaStatusCode = کد وضعیت خام هماوا (StudentStatusId) وقتی خالی است
 *   2) graduateDate = تاریخ توقف/فارغ‌التحصیلی شمسی (از GradStopDate میلادی) وقتی خالی است
 *   3) status = نگاشت هماوا→داخلی (طبق جدول تأییدشده) — فقط اگر با مقدار جدید فرق دارد
 *      و مقدار فعلی خالی/UNKNOWN نباشد یا حتی اگر UNKNOWN باشد ولی نگاشت قطعی داریم.
 *
 * نگاشت هماوا (StudentStatusId -> internal):
 *   1 در حال تحصیل -> ACTIVE
 *   2 فارغ التحصیل -> GRADUATED
 *   3 فارغ‌التحصیل و عدم تسویه -> GRADUATED
 *   4 مهمان از -> TRANSFERRED
 *   5 اتمام مهمانی -> TRANSFERRED
 *   6 اخراج -> EXPELLED
 *   7 انتقال به -> TRANSFERRED
 *   8 انصراف از تحصیل -> WITHDRAWN
 *   9 عدم مراجعه -> NO_SHOW
 *   12 فوت -> DECEASED
 *   14 لغو قبولی -> NO_SHOW
 *   15 معلق(بلاتکلیف) -> UNKNOWN
 *   16 تغییر رشته -> TRANSFERRED
 *
 * ایمنی: dry-run پیش‌فرض؛ --apply برای نوشتن؛ بکاپ JSONL قبل از هر تغییر؛
 *       تراکنش واحد؛ فقط universityId=4 (شمس). تکرار StudentNumber در منبع با
 *       اولویت ردیف دارای GradStopDate/وضعیت غیرUNKNOWN رفع می‌شود.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import pg from 'pg';

const { Pool } = pg;
const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith('--')) {
    const k = a.slice(2);
    args[k] = (process.argv[i + 1] && !process.argv[i + 1].startsWith('--')) ? process.argv[++i] : 'true';
  }
}
const FILE = args.file || '/tmp/shams_src_students.json';
const UNI = Number(args.uni || 4);
const APPLY = args.apply === 'true';
const STAMP = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
const BACKUP = args.backup || `/tmp/shams-backup-status-grad-${STAMP}.jsonl`;
const REPORT = args.report || `/tmp/shams-backup-status-grad-${STAMP}.json`;

const HAMAVA_STATUS_TO_INTERNAL = Object.freeze({
  '1': 'ACTIVE',
  '2': 'GRADUATED',
  '3': 'GRADUATED',
  '4': 'TRANSFERRED',
  '5': 'TRANSFERRED',
  '6': 'EXPELLED',
  '7': 'TRANSFERRED',
  '8': 'WITHDRAWN',
  '9': 'NO_SHOW',
  '12': 'DECEASED',
  '14': 'NO_SHOW',
  '15': 'UNCLEAR',
  '16': 'TRANSFERRED',
});

function isBlank(v) { return v == null || (typeof v === 'string' && v.trim() === ''); }
function norm(v) { return String(v ?? '').trim(); }

// Gregorian -> Jalali (algorithmic). Returns {jy,jm,jd} or null.
function gregorianToJalali(gy, gm, gd) {
  const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  let jy = gy <= 1600 ? 0 : 979;
  gy = gy <= 1600 ? gy - 621 : gy - 1600;
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days = 365 * gy + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100)
    + Math.floor((gy2 + 399) / 400) - 80 + gd + g_d_m[gm - 1];
  jy += 33 * Math.floor(days / 12053); days %= 12053;
  jy += 4 * Math.floor(days / 1461); days %= 1461;
  jy += Math.floor((days - 1) / 365);
  if (days > 365) days = (days - 1) % 365;
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return { jy, jm, jd };
}
function toJalaliDateStr(v) {
  const s = norm(v);
  if (!s) return null;
  // accept YYYY-MM-DD or YYYY/MM/DD or ISO
  const m = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
  if (!m) return null;
  const gy = Number(m[1]), gm = Number(m[2]), gd = Number(m[3]);
  if (gy < 1700 || gy > 2300 || gm < 1 || gm > 12 || gd < 1 || gd > 31) return null;
  const j = gregorianToJalali(gy, gm, gd);
  if (!j || j.jy < 1200 || j.jy > 1500) return null;
  return `${j.jy}/${String(j.jm).padStart(2, '0')}/${String(j.jd).padStart(2, '0')}`;
}

function pickBetter(a, b) {
  // prefer row with GradStopDate, then with known status mapping, then first
  const score = (r) => (r.GradStopDate ? 2 : 0) + (HAMAVA_STATUS_TO_INTERNAL[norm(r.StudentStatusId)] ? 1 : 0);
  return score(b) > score(a) ? b : a;
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgres://afagh:afagh@localhost:5432/afagh_db' });

async function main() {
  if (!existsSync(FILE)) throw new Error(`فایل منبع یافت نشد: ${FILE}`);
  const raw = JSON.parse(readFileSync(FILE, 'utf8').replace(/^\uFEFF/, ''));
  const rows = Array.isArray(raw) ? raw : [raw];

  // dedupe by StudentNumber
  const byCode = new Map();
  let dupes = 0;
  for (const r of rows) {
    const code = norm(r.StudentNumber);
    if (!code) continue;
    if (byCode.has(code)) { byCode.set(code, pickBetter(byCode.get(code), r)); dupes++; }
    else byCode.set(code, r);
  }

  const { rows: dbRows } = await pool.query('SELECT current_database() AS db');
  const dbName = dbRows[0]?.db || '?';
  const { rows: students } = await pool.query(
    `SELECT id, "studentCode", status, "samaStatusCode", "graduateDate"::text AS "graduateDate"
     FROM students WHERE "universityId"=$1 ORDER BY "studentCode"`, [UNI]);

  const plans = [];
  const warnings = [];
  let srcMissing = 0;
  let noChange = 0;

  for (const s of students) {
    const code = norm(s.studentCode);
    const src = byCode.get(code);
    if (!src) { srcMissing++; continue; }

    const srcStatusId = norm(src.StudentStatusId);
    const mapped = HAMAVA_STATUS_TO_INTERNAL[srcStatusId] || null;
    if (!mapped && srcStatusId) warnings.push(`${code}: کد وضعیت هماوا ناشناخته ${srcStatusId} (${norm(src.StatusTitle)})`);

    const gradJalali = toJalaliDateStr(src.GradStopDate);
    if (src.GradStopDate && !gradJalali) warnings.push(`${code}: GradStopDate قابل تبدیل نیست: ${src.GradStopDate}`);

    const before = {};
    const after = {};

    // samaStatusCode: store raw Hamava student status id when empty
    if (isBlank(s.samaStatusCode) && srcStatusId) {
      before.samaStatusCode = s.samaStatusCode;
      after.samaStatusCode = srcStatusId;
    }

    // graduateDate: fill only when empty and source has grad stop date
    if (isBlank(s.graduateDate) && gradJalali) {
      before.graduateDate = s.graduateDate;
      after.graduateDate = gradJalali;
    }

    // status: remap when mapped exists and differs
    if (mapped && norm(s.status) !== mapped) {
      before.status = s.status;
      after.status = mapped;
    }

    const cols = Object.keys(after);
    if (cols.length) plans.push({ id: s.id, code, before, after, srcStatusId, srcTitle: norm(src.StatusTitle) });
    else noChange++;
  }

  const fieldCounts = {};
  const statusTransitions = {};
  for (const p of plans) {
    for (const k of Object.keys(p.after)) fieldCounts[k] = (fieldCounts[k] || 0) + 1;
    if (p.after.status) {
      const key = `${p.before.status ?? '<null>'} -> ${p.after.status} (src ${p.srcStatusId}:${p.srcTitle})`;
      statusTransitions[key] = (statusTransitions[key] || 0) + 1;
    }
  }

  console.log(`DB: ${dbName} | uni=${UNI} | students=${students.length} | sourceRows=${rows.length} uniqueSrc=${byCode.size} dupes=${dupes}`);
  console.log(`srcMissingForProd=${srcMissing} | noChange=${noChange} | plans=${plans.length}`);
  for (const [k, v] of Object.entries(fieldCounts).sort()) console.log(`  ${k}: ${v}`);
  console.log('status transitions:');
  for (const [k, v] of Object.entries(statusTransitions).sort((a,b)=>b[1]-a[1])) console.log(`  ${v} x ${k}`);
  if (warnings.length) {
    console.log(`warnings (${warnings.length}):`);
    for (const w of warnings.slice(0, 30)) console.log(`  - ${w}`);
    if (warnings.length > 30) console.log(`  ... +${warnings.length - 30} more`);
  }
  for (const p of plans.slice(0, 8)) console.log('sample', p.code, 'before=', JSON.stringify(p.before), 'after=', JSON.stringify(p.after));

  const report = { generatedAt: new Date().toISOString(), db: dbName, uni: UNI, apply: APPLY, students: students.length, sourceRows: rows.length, uniqueSrc: byCode.size, dupes, srcMissingForProd: srcMissing, noChange, plans: plans.length, fieldCounts, statusTransitions, warnings, sample: plans.slice(0, 50) };

  if (APPLY) {
    mkdirSync(dirname(BACKUP), { recursive: true });
    writeFileSync(BACKUP, plans.map(p => JSON.stringify({ at: new Date().toISOString(), table: 'students', id: p.id, studentCode: p.code, before: p.before, after: p.after, srcStatusId: p.srcStatusId })).join('\n') + (plans.length ? '\n' : ''), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const p of plans) {
        const cols = Object.keys(p.after);
        const sets = cols.map((c, i) => `"${c}" = $${i + 2}`).join(', ');
        await client.query(`UPDATE students SET ${sets} WHERE id=$1`, [p.id, ...cols.map(c => p.after[c])]);
      }
      await client.query('COMMIT');
      console.log(`APPLIED: ${plans.length} students updated. backup=${plans.length ? BACKUP : '(none)'}`);
    } catch (e) {
      await client.query('ROLLBACK');
      console.error('ROLLBACK due to error:', e.message);
      throw e;
    } finally {
      client.release();
    }
  } else {
    console.log('DRY-RUN (no changes). Use --apply to write.');
  }
  mkdirSync(dirname(REPORT), { recursive: true });
  writeFileSync(REPORT, JSON.stringify(report, null, 2), 'utf8');
  console.log(`report=${REPORT}`);
  await pool.end();
}

main().catch(async (e) => { console.error(e); try { await pool.end(); } catch {} process.exit(1); });
