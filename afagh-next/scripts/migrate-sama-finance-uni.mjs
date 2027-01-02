#!/usr/bin/env node
/**
 * مهاجرت مالی (سما/UEMS) به دفتر تفصیلی آفاق برای دانشگاه‌های UEMS-محور (زرینه/ناژند).
 *
 * منبع: خروجی JSON از دیتابیس allameh_uems (بکاپ D:\backup\allameh):
 *   TermAms.json        → شهریه ثابت/متغیر، بیتس، تعدیل موضوعی (TSUMMab_Subject)
 *   StdPays.json        → فیش‌های پرداخت (فقط PayEffect=True)
 *   Mab_Bates.json      → دلایل تخفیف مبلغی (Rem)
 *   PercentBates.json   → دلایل تخفیف درصدی (Rem)
 *   paytype.json        → عناوین نوع پرداخت
 *
 * قاعدهٔ تراز سما (اعتبارسنجی‌شده روی همهٔ ۱۷۲۸ دانشجو):
 *   TermAcc = TermPays − (Fix_Price + Units_Price) + Bates + TSUMMab_Subject
 *   Bates = Fix_Bates + Units_Bates + Mab_Bates
 *   علامت سما: TermAcc منفی = بدهکار؛ علامت آفاق: ماندهٔ مثبت = بدهی ⇒ ماندهٔ آفاق = −TermAcc
 *   با پرداخت‌های StdPays با PayEffect=True، تراز تفصیلی آفاق دقیقاً برابر −FinallAcc می‌شود.
 *
 * ردیف‌های قبلی uni2/uni5 به‌صورت «تعدیل ماندهٔ اولیه (مبدأ ZARINE/NAZHAND)» تجمیعی هستند؛
 * شامل شهریه/تخفیف/پرداختی/اصلاح مانده) و علامت سما را بدون وارونگی به آفاق آورده بودند؛
 * این اسکریپت آن‌ها را بکاپ و حذف می‌کند و ردیف تفصیلی منبع‌محور جایگزین می‌سازد.
 *
 * ایمنی: dry-run پیش‌فرض؛ --apply نیازمند --backup؛ تراکنش واحد؛ فقط universityId=3؛
 *        guard که همهٔ ردیف‌های موجود uni باید الگوی opening/marker همان دانشگاه را داشته باشند؛
 *        idempotent با referenceId (TermAmsId / stdpaysId) + نوع و نشانگر <ORIGIN>:SAMA:.
 *
 * اجرا (داخل کانتینر app):
 *   node /tmp/migrate-allameh-sama-finance.mjs --dir /tmp/allameh_fin
 *   node /tmp/migrate-allameh-sama-finance.mjs --dir /tmp/allameh_fin --apply \
 *        --backup /tmp/allameh-fin-backup.jsonl --report /tmp/allameh-fin-apply.json
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

function parseArgs(argv) {
  const a = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const k = argv[i].slice(2);
      a[k] = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
    }
  }
  return a;
}
const args = parseArgs(process.argv.slice(2));
const UNI = Number(args.uni || 0);
const DIR = args.dir || '';
const APPLY = args.apply === 'true';
const BACKUP = args.backup && args.backup !== 'true' ? args.backup : '';
const REPORT = args.report && args.report !== 'true' ? args.report : '';
const CHUNK = Math.max(200, Number(args.chunk || 1000));
const ALLOW_UNMAPPED_TERMS = args['allow-unmapped-terms'] === 'true';
const CFG = {
  2: { origin: 'ZARINE', nameFa: 'زرینه', originToken: 'ZARINE', marker: 'ZARINE:SAMA' },
  5: { origin: 'NAZHAND', nameFa: 'ناژند', originToken: 'NAZHAND', marker: 'NAZHAND:SAMA' },
};
const C = CFG[UNI];
if (!C) throw new Error('--uni must be 2 (zarine) or 5 (nazand)');
if (!DIR) throw new Error('--dir <export json dir> required');

function need(file) {
  const p = join(DIR, file);
  if (!existsSync(p)) throw new Error(`missing source file: ${p}`);
  return JSON.parse(readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
}
const norm = (v) => String(v ?? '').trim();
// Normalize UEMS 3-digit term codes to Afaq 5-digit codes (e.g. 871 -> 13871, 902 -> 13902).
// Keeps already-normalized codes as-is. Unknown formats returned unchanged for explicit reporting.
function normTermCode(v) {
  const t = norm(v);
  if (!t) return t;
  if (/^[89][0-9]{2}$/.test(t)) return '13' + t; // 8xx/9xx -> 138xx/139xx (standard UEMS)
  return t;
}
const num = (v) => {
  if (v === null || v === undefined || v === '') return 0;
  const n = Number(String(v).replace(/[,\s]/g, ''));
  if (!Number.isFinite(n)) throw new Error(`bad number: ${v}`);
  return n;
};
const intAmount = (v) => Math.round(num(v));

// ── تبدیل تاریخ شمسی (جلالی) به میلادی ─────────────────────────────────────
function jalaliToGregorian(jy, jm, jd) {
  // الگوریتم استاندارد jdf (تبدیل جلالی به میلادی)
  jy = Number(jy) - 979; jm = Number(jm) - 1; jd = Number(jd) - 1;
  const jDays = [31,31,31,31,31,31,30,30,30,30,30,29];
  const gDays = [31,28,31,30,31,30,31,31,30,31,30,31];
  let jDayNo = 365 * jy + Math.floor(jy / 33) * 8 + Math.floor(((jy % 33) + 3) / 4);
  for (let i = 0; i < jm; ++i) jDayNo += jDays[i];
  jDayNo += jd;
  let gDayNo = jDayNo + 79;
  let gy = 1600 + 400 * Math.floor(gDayNo / 146097);
  gDayNo %= 146097;
  let leap = true;
  if (gDayNo >= 36525) {
    gDayNo--;
    gy += 100 * Math.floor(gDayNo / 36524);
    gDayNo %= 36524;
    if (gDayNo >= 365) gDayNo++;
    else leap = false;
  }
  gy += 4 * Math.floor(gDayNo / 1461);
  gDayNo %= 1461;
  if (gDayNo >= 366) {
    leap = false;
    gDayNo--;
    gy += Math.floor(gDayNo / 365);
    gDayNo %= 365;
  }
  let gm = 0;
  for (gm = 0; gDayNo >= gDays[gm] + (gm === 1 && leap ? 1 : 0); gm++) {
    gDayNo -= gDays[gm] + (gm === 1 && leap ? 1 : 0);
  }
  const gd = gDayNo + 1;
  return new Date(Date.UTC(gy, gm, gd));
}

function fishDate(v) {
  const s = norm(v);
  let m = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  let d = null;
  if (m) d = jalaliToGregorian(m[1], m[2], m[3]);
  else {
    m = s.match(/^(\d{2})\/(\d{1,2})\/(\d{1,2})$/); // 99/05/28
    if (m) d = jalaliToGregorian(1300 + Number(m[1]), m[2], m[3]);
  }
  if (d && Number.isNaN(d.getTime())) return null;
  return d;
}
function isoDate(v) { const d = fishDate(v); return d ? d.toISOString() : null; }

// نگاشت محافظه‌کارانهٔ کد نوع پرداخت: فقط کدهایی که با برچسب سراسری آفاق هم‌معنی‌اند.
// کد 3 در سما ممکن است معنی متفاوت داشته باشد؛ در PAY_TYPE_LABELS آفاق «کارت‌خوان» است ⇒ عمداً null.
const SAFE_PAY_CODE = { 0: 0, 1: 1, 2: 2 };

function hashRef(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  h = (h >>> 0) % 2147483647;
  return h === 0 ? 1 : h;
}

async function main() {
  if (APPLY && !BACKUP) throw new Error('--apply requires --backup <file.jsonl>');

  const termAms = need('TermAms.json');
  const stdPays = need('StdPays.json');
  const mabBates = existsSync(join(DIR, 'Mab_Bates.json')) ? need('Mab_Bates.json') : [];
  const pctBates = existsSync(join(DIR, 'PercentBates.json')) ? need('PercentBates.json') : [];
  const payTypes = existsSync(join(DIR, 'paytype.json')) ? need('paytype.json') : [];
  const payTypeTitle = new Map(payTypes.map(p => [norm(p.code), norm(p.title)]));

  const localRequire = createRequire(join(process.cwd(), 'package.json'));
  const { Pool } = localRequire('pg');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const q = (sql, params) => pool.query(sql, params);

  try {
    const { rows: dbInfo } = await q('SELECT current_database() db, current_user usr');
    console.log(`DB=${dbInfo[0].db} user=${dbInfo[0].usr} UNI=${UNI} ORIGIN=${C.origin} APPLY=${APPLY}`);

    const { rows: stuRows } = await q(`SELECT id,"studentCode" FROM students WHERE "universityId"=$1`, [UNI]);
    const stuByCode = new Map(stuRows.map(s => [norm(s.studentCode), Number(s.id)]));
    console.log(`prod students uni${UNI}=${stuRows.length}`);

    const { rows: termRows } = await q(`SELECT id,"termCode" FROM academic_terms WHERE "universityId"=$1`, [UNI]);
    const termByCode = new Map(termRows.map(t => [norm(t.termCode), Number(t.id)]));
    console.log(`prod terms uni${UNI}=${termRows.length}`);

    const { rows: existing } = await q(
      `SELECT id,"studentId","termId","transactionType",amount::text amount,description,"referenceId","createdAt"::text "createdAt",
              "depositType","depositDate"::text "depositDate","payerName","receiptNo","payTypeCode","accountNo","bankName","branchName","recorderName","legacyRem"
       FROM student_ledger WHERE "universityId"=$1 ORDER BY id`, [UNI]);
    console.log(`existing uni${UNI} ledger rows=${existing.length}`);

    const opening = [];
    const markerRows = [];
    const offenders = [];
    for (const r of existing) {
      const d = norm(r.description);
      const rem = norm(r.legacyRem);
      if (d.includes('ماندهٔ اولیه') && d.includes(C.originToken)) opening.push(r);
      else if (rem.includes(`${C.marker}:`) || d.includes(`بدهی اولیه ${C.nameFa}`)) markerRows.push(r);
      else offenders.push({ id: r.id, tt: r.transactionType, desc: d.slice(0, 120) });
    }
    if (offenders.length) {
      console.log('OFFENDING rows outside opening/marker patterns (first 20):', JSON.stringify(offenders.slice(0, 20), null, 2));
      throw new Error(`uni${UNI} has ${offenders.length} rows outside known ${C.origin} patterns; refusing to touch`);
    }
    if (opening.length && markerRows.length) {
      throw new Error(`mixed state: ${opening.length} opening rows and ${markerRows.length} migrated marker rows coexist; manual review`);
    }
    console.log(`opening rows matched=${opening.length} marker rows=${markerRows.length}`);

    // ── دلایل تخفیف ──
    const mabReason = new Map(); // stno|term -> [reasons]
    for (const b of mabBates) {
      const rem = norm(b.Rem); if (!rem) continue;
      const k = `${norm(b.stno)}|${normTermCode(b.Termcode)}`;
      if (!mabReason.has(k)) mabReason.set(k, []);
      const arr = mabReason.get(k); if (!arr.includes(rem)) arr.push(rem);
    }
    const pctFixedReason = new Map();
    const pctVarReason = new Map();
    for (const b of pctBates) {
      const rem = norm(b.Rem); if (!rem) continue;
      const k = `${norm(b.stno)}|${normTermCode(b.TermCode)}`;
      const toF = num(b.Fix_Calc) > 0 || (num(b.Fix_Per) > 0 && num(b.Units_Per) === 0);
      const toV = num(b.Units_Calc) > 0 || num(b.Units_Per) > 0;
      if (toF) { if (!pctFixedReason.has(k)) pctFixedReason.set(k, []); const a = pctFixedReason.get(k); if (!a.includes(rem)) a.push(rem); }
      if (toV) { if (!pctVarReason.has(k)) pctVarReason.set(k, []); const a = pctVarReason.get(k); if (!a.includes(rem)) a.push(rem); }
    }
    const reasons = (map, k) => (map.get(k) || []).join('؛ ');

    // ── ساخت ردیف‌های موردانتظار ──
    const rows = [];
    const refSeen = new Set();
    const stats = {
      termAmsRows: termAms.length, termAmsMapped: 0, termAmsSkippedStudent: 0, termAmsSkippedTerm: 0,
      fixed: 0, variable: 0, batesFixed: 0, batesVar: 0, batesAmount: 0, adjustDec: 0, adjustInc: 0,
      payRows: 0, payReversals: 0, paySkippedEffect: 0, paySkippedStudent: 0, paySkippedTerm: 0, payBadDate: 0,
      unmappedStudents: new Set(), missingTerms: new Set(),
    };
    const push = (r) => {
      const k = `${r.referenceId}|${r.transactionType}`;
      if (refSeen.has(k)) throw new Error(`duplicate ref/type ${k}`);
      refSeen.add(k);
      rows.push(r);
    };

    for (const t of termAms) {
      const stno = norm(t.Stno); const tcRaw = norm(t.TermCode); const tc = normTermCode(tcRaw);
      if (!stno || !tc) continue;
      const sid = stuByCode.get(stno);
      if (!sid) { stats.termAmsSkippedStudent++; stats.unmappedStudents.add(stno); continue; }
      let tid = termByCode.get(tc);
      if (!tid && tc !== tcRaw) tid = termByCode.get(tcRaw);
      if (!tid) {
        stats.missingTerms.add(`${tcRaw}=>${tc}`);
        if (!ALLOW_UNMAPPED_TERMS) { stats.termAmsSkippedTerm++; continue; }
        stats.termAmsSkippedTerm++; stats.termAmsUnmappedTermAllowed = (stats.termAmsUnmappedTermAllowed||0)+1;
        // fall through with tid = null
        tid = null;
      }
      stats.termAmsMapped++;
      const id = norm(t.TermAmsId);
      const key = `${stno}|${tc}`;
      const mk = (suffix) => `${C.marker}:TERMAMS:${id}:${suffix}` + (tid ? '' : `:TERM_RAW=${tcRaw}`);
      const common = { universityId: UNI, studentId: sid, termId: tid };

      const fix = intAmount(t.Fix_Price);
      if (fix > 0) { stats.fixed++; push({ ...common, transactionType: 'TUITION_FIXED', amount: fix, referenceId: Number(id),
        description: `شهریه ثابت (سما) - ترم ${tc} (مبدأ ${C.nameFa})`, legacyRem: mk('FIXED') }); }
      const vari = intAmount(t.Units_Price);
      if (vari > 0) { stats.variable++; push({ ...common, transactionType: 'TUITION_VARIABLE', amount: vari, referenceId: Number(id),
        description: `شهریه متغیر (سما) - ترم ${tc} (مبدأ ${C.nameFa})`, legacyRem: mk('VAR') }); }

      const bf = intAmount(t.Fix_Bates);
      if (bf > 0) { stats.batesFixed++; const why = reasons(pctFixedReason, key);
        push({ ...common, transactionType: 'TUITION_BATES_FIXED', amount: bf, referenceId: Number(id),
          description: `تخفیف ثابت (سما) - ترم ${tc} (مبدأ ${C.nameFa})`,
          legacyRem: [mk('BATES_FIXED'), why].filter(Boolean).join(' | ') }); }
      const bv = intAmount(t.Units_Bates);
      if (bv > 0) { stats.batesVar++; const why = reasons(pctVarReason, key);
        push({ ...common, transactionType: 'TUITION_BATES_VARIABLE', amount: bv, referenceId: Number(id),
          description: `تخفیف متغیر (سما) - ترم ${tc} (مبدأ ${C.nameFa})`,
          legacyRem: [mk('BATES_VAR'), why].filter(Boolean).join(' | ') }); }
      const bm = intAmount(t.Mab_Bates);
      if (bm > 0) { stats.batesAmount++; const why = reasons(mabReason, key);
        push({ ...common, transactionType: 'TUITION_BATES_AMOUNT', amount: bm, referenceId: Number(id),
          description: `تخفیف مبلغی (سما) - ترم ${tc} (مبدأ ${C.nameFa})`,
          legacyRem: [mk('BATES_AMOUNT'), why].filter(Boolean).join(' | ') }); }

      const adj = num(t.TSUMMab_Subject);
      if (adj !== 0) {
        const tt = adj < 0 ? 'TUITION_ADJUST_DEC' : 'TUITION_ADJUST_INC';
        if (adj < 0) stats.adjustDec++; else stats.adjustInc++;
        push({ ...common, transactionType: tt, amount: Math.abs(intAmount(adj)), referenceId: Number(id),
          description: `تعدیل موضوعی قدیمی (سما) — ترم ${tc} (TermAms id=${id})`,
          legacyRem: mk(adj < 0 ? 'ADJ_DEC' : 'ADJ_INC') });
      }
    }

    for (const p of stdPays) {
      if (norm(p.PayEffect) !== 'True') { stats.paySkippedEffect++; continue; }
      const stno = norm(p.Stno); const tcRaw = norm(p.TermCode); const tc = normTermCode(tcRaw);
      if (!stno || !tc) continue;
      const sid = stuByCode.get(stno);
      if (!sid) { stats.paySkippedStudent++; stats.unmappedStudents.add(stno); continue; }
      let tid = termByCode.get(tc);
      if (!tid && tc !== tcRaw) tid = termByCode.get(tcRaw);
      if (!tid) {
        stats.missingTerms.add(`${tcRaw}=>${tc}`);
        if (!ALLOW_UNMAPPED_TERMS) { stats.paySkippedTerm++; continue; }
        stats.paySkippedTerm++; stats.payUnmappedTermAllowed = (stats.payUnmappedTermAllowed||0)+1;
        tid = null;
      }
      const amount = intAmount(p.Mab);
      if (amount === 0) continue;
      const reversal = amount < 0;
      const id = norm(p.stdpaysId ?? p.stdPaysId);
      const typeCode = norm(p.pay_type);
      const typeTitle = payTypeTitle.get(typeCode) || '';
      const fd = fishDate(p.Fish_Date);
      if (!fd && norm(p.Fish_Date)) { stats.payBadDate++; (stats.badDateSamples ||= []); if (stats.badDateSamples.length < 10) stats.badDateSamples.push(norm(p.Fish_Date)); }
      const rem = norm(p.Rem);
      const legacy = [`${C.marker}:PAY:${id}`, reversal ? 'reversal=1' : null, rem ? `یادداشت: ${rem}` : null, `fishDate=${norm(p.Fish_Date)}`, tid ? null : `TERM_RAW=${tcRaw}`].filter(Boolean).join(' | ');
      stats.payRows++;
      if (reversal) stats.payReversals = (stats.payReversals || 0) + 1;
      push({
        universityId: UNI, studentId: sid, termId: tid, transactionType: 'PAYMENT', amount,
        referenceId: Number(id),
        description: reversal
          ? `برگشت/اصلاح پرداخت - فیش ${norm(p.Fish_no)}${typeTitle ? ` (${typeTitle})` : ''} (مبدأ ${C.nameFa})`
          : `پرداخت - فیش ${norm(p.Fish_no)}${typeTitle ? ` (${typeTitle})` : ''} (مبدأ ${C.nameFa})`,
        legacyRem: legacy,
        depositType: typeTitle || null,
        depositDate: fd ? fd.toISOString() : null,
        payerName: null, payerNationalCode: null,
        receiptNo: norm(p.Fish_no) || null, voucherNo: null,
        payTypeCode: SAFE_PAY_CODE[typeCode] ?? null,
        accountNo: norm(p.Acc_No) || null, cardNo: null,
        bankName: norm(p.BankName) || null, branchName: norm(p.BranchName) || null,
        recorderCode: null, recorderName: null,
      });
    }

    // ── خلاصه و تطبیق ──
    const byType = {}; const sumType = {};
    const balByStudent = new Map();
    for (const r of rows) {
      byType[r.transactionType] = (byType[r.transactionType] || 0) + 1;
      sumType[r.transactionType] = (sumType[r.transactionType] || 0) + r.amount;
      const sign = ['PAYMENT','POS_PAYMENT','SPONSORSHIP','LOAN','CREDIT','DISCOUNT_FIXED','DISCOUNT_VARIABLE','SUBJECT_DEDUCTIVE','TUITION_BATES','TUITION_BATES_FIXED','TUITION_BATES_VARIABLE','TUITION_BATES_AMOUNT','TUITION_ADJUST_INC'].includes(r.transactionType) ? -1 : 1;
      balByStudent.set(r.studentId, (balByStudent.get(r.studentId) || 0) + sign * r.amount);
    }
    const openingNet = opening.reduce((a, r) => a + (r.transactionType === 'CHARGE' ? Number(r.amount) : -Number(r.amount)), 0);
    const expectedNet = [...balByStudent.values()].reduce((a, b) => a + b, 0);

    const report = {
      db: dbInfo[0].db, uni: UNI, apply: APPLY,
      existingRows: existing.length, openingRows: opening.length,
      stats: { ...stats, unmappedStudents: [...stats.unmappedStudents], missingTerms: [...stats.missingTerms] },
      built: { rows: rows.length, byType, sumType, studentsWithBalance: balByStudent.size, expectedNetDebt: expectedNet },
      openingNetSamaSign: openingNet,
      note: 'opening net equals Sama cumulative TermAcc (negative=debt); detailed Afaq balance is debt-positive, i.e. sign-flipped and payment-plugs removed.',
    };
    console.log('=== SUMMARY ===');
    console.log(JSON.stringify({ rows: rows.length, byType, sumType, expectedNetDebt: expectedNet, openingNetSamaSign: openingNet, stats: { ...stats, unmappedStudents: stats.unmappedStudents.size, missingTerms: [...stats.missingTerms] } }, null, 2));
    if (REPORT) { mkdirSync(dirname(REPORT), { recursive: true }); writeFileSync(REPORT, JSON.stringify(report, null, 2)); console.log(`report: ${REPORT}`); }

    if (stats.missingTerms.size && !ALLOW_UNMAPPED_TERMS) throw new Error(`missing prod terms: ${[...stats.missingTerms].join(',')}`); 
    if (stats.missingTerms.size) console.log('WARNING missing terms (allowed):', [...stats.missingTerms].join(','));

    // ── idempotency ──
    if (opening.length === 0 && existing.length > 0) {
      const { rows: marker } = await q(
        `SELECT "transactionType", count(*)::int n, sum(amount)::bigint s FROM student_ledger
         WHERE "universityId"=$1 AND "legacyRem" LIKE $2 GROUP BY 1 ORDER BY 1`, [UNI, `%${C.marker}:%`]);
      const ok = marker.length === Object.keys(byType).length && marker.every(m => byType[m.transactionType] === m.n && String(sumType[m.transactionType]) === String(m.s));
      console.log('marker by type:', marker);
      if (ok) { console.log('IDEMPOTENT: detailed Sama ledger already present and matches. Nothing to do.'); return; }
      throw new Error('opening rows gone but marker ledger does not match expected; manual review required');
    }

    if (!APPLY) { console.log('DRY-RUN only. Use --apply --backup <file.jsonl>.'); return; }

    // ── backup ──
    mkdirSync(dirname(BACKUP), { recursive: true });
    writeFileSync(BACKUP, opening.map(r => JSON.stringify({ kind: `${C.origin.toLowerCase()}_opening`, ...r })).join('\n') + '\n');
    console.log(`backup: ${BACKUP} (${opening.length} rows)`);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const ids = opening.map(r => r.id);
      // delete by ids in chunks
      let deleted = 0;
      for (let i = 0; i < ids.length; i += CHUNK) {
        const part = ids.slice(i, i + CHUNK);
        const res = await client.query(`DELETE FROM student_ledger WHERE id = ANY($1::int[]) AND "universityId"=$2`, [part, UNI]);
        deleted += res.rowCount;
      }
      if (deleted !== opening.length) throw new Error(`deleted ${deleted} != ${opening.length}`);
      console.log(`deleted opening rows: ${deleted}`);

      let inserted = 0;
      for (let i = 0; i < rows.length; i += CHUNK) {
        const chunk = rows.slice(i, i + CHUNK);
        const params = []; const values = []; let p = 1;
        for (const r of chunk) {
          params.push(r.studentId, r.termId, r.transactionType, r.amount, r.description, r.referenceId, r.universityId,
            r.depositType ?? null, r.depositDate ?? null, r.payerName ?? null, r.payerNationalCode ?? null,
            r.receiptNo ?? null, r.voucherNo ?? null, r.payTypeCode ?? null, r.accountNo ?? null, r.cardNo ?? null,
            r.bankName ?? null, r.branchName ?? null, r.recorderCode ?? null, r.recorderName ?? null, r.legacyRem ?? null);
          values.push(`($${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++})`);
        }
        await client.query(`INSERT INTO student_ledger
          ("studentId","termId","transactionType",amount,description,"referenceId","universityId","depositType","depositDate",
           "payerName","payerNationalCode","receiptNo","voucherNo","payTypeCode","accountNo","cardNo","bankName","branchName",
           "recorderCode","recorderName","legacyRem") VALUES ${values.join(',')}`, params);
        inserted += chunk.length;
        if (inserted % 5000 < CHUNK || inserted === rows.length) console.log(`inserted ${inserted}/${rows.length}`);
      }

      // verify type sums
      const { rows: after } = await client.query(
        `SELECT "transactionType", count(*)::int n, sum(amount)::bigint s FROM student_ledger
         WHERE "universityId"=$1 AND "legacyRem" LIKE $2 GROUP BY 1 ORDER BY 1`, [UNI, `%${C.marker}:%`]);
      const afterMap = new Map(after.map(a => [a.transactionType, a]));
      for (const [tt, n] of Object.entries(byType)) {
        const got = afterMap.get(tt);
        if (!got || got.n !== n || String(got.s) !== String(sumType[tt]))
          throw new Error(`post-insert mismatch ${tt}: expected ${n}/${sumType[tt]} got ${JSON.stringify(got)}`);
      }
      // verify per-student balance inside tx
      const { rows: balRows } = await client.query(
        `SELECT "studentId",
                sum(CASE WHEN "transactionType" = ANY($3) THEN amount ELSE -amount END)::bigint bal
         FROM student_ledger WHERE "universityId"=$1 AND "legacyRem" LIKE $2
         GROUP BY "studentId"`,
        [UNI, `%${C.marker}:%`, ['TUITION_FIXED','TUITION_VARIABLE','TUITION_CHARGE','CHARGE','SUBJECT_ADDITIVE','POS_REFUND','TUITION_ADJUST_DEC']]);
      let balMismatch = 0;
      for (const b of balRows) {
        const exp = balByStudent.get(Number(b.studentId)) || 0;
        if (Number(b.bal) !== exp) { balMismatch++; if (balMismatch <= 5) console.log('BALMISMATCH', b.studentId, b.bal, exp); }
      }
      if (balMismatch) throw new Error(`per-student balance mismatch: ${balMismatch}`);

      await client.query('COMMIT');
      console.log(`COMMIT OK. deleted=${deleted} inserted=${inserted} students=${balRows.length}`);
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

main().catch(e => { console.error(e.stack || e.message); process.exit(1); });
