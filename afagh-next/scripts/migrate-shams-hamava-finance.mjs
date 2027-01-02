#!/usr/bin/env node
/**
 * Shams (Hamava) finance migration: replace aggregated uni-4 opening ledger rows
 * with source-backed detailed rows from Hamava SQL Server extracts.
 *
 * Source JSON files (exported from restored backup `shams_hamava_tmp`):
 *   students_all.json, terms.json, student_term_fin.json, payments.json,
 *   student_additional.json, student_discounts.json, paytypes.json, paymentlogs.json
 *
 * Scope (source-backed, conservative):
 * - Charges/discounts: only students+terms present in Financial.StudentTermFinancials
 *   and mapped to a prod Shams student code. This matches the existing opening scope
 *   plus missing STF terms (101-104 => 14004-14007, 891/892 => 13891/13892).
 * - Payments: active EducationPayments (IsActive=True, verified or not) for mapped
 *   students that have STF rows (same scope as charges). Active payments for mapped
 *   students with NO STF rows are reported and excluded (no term-level charge source;
 *   importing only payments would distort balances). Totals-only/no-row cases are reported.
 * - Existing opening rows (uni 4, referenceId NULL, "تعدیل ماندهٔ اولیه ... (مبدأ SHAMS)")
 *   are backed up then deleted before inserting detailed rows.
 *
 * Safety:
 * - dry-run by default. --apply writes.
 * - --apply requires --backup <file.jsonl>.
 * - single transaction for delete+insert.
 * - uni 4 only.
 * - deterministic referenceId hash + legacyRem markers for idempotency/audit.
 * - rerun: if no opening rows remain and expected marker rows already match, no-op.
 *
 * Usage:
 *   node scripts/migrate-shams-hamava-finance.mjs --dir /tmp/shams_fin
 *   node scripts/migrate-shams-hamava-finance.mjs --dir /tmp/shams_fin --apply --backup /tmp/shams-fin-backup.jsonl
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

function parseArgs(argv) {
  const a = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) {
      const k = argv[i].slice(2);
      const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : 'true';
      a[k] = v;
    }
  }
  return a;
}
const args = parseArgs(process.argv.slice(2));
const DIR = args.dir || '.';
const UNI = Number(args.uni || 4);
const APPLY = args.apply === 'true';
const BACKUP = args.backup && args.backup !== 'true' ? args.backup : '';
const REPORT = args.report && args.report !== 'true' ? args.report : '';
const CHUNK = Math.max(200, Number(args.chunk || 1000));

function need(file) {
  const candidates = [join(DIR, file), join(DIR, 'shams_src_' + file), join(DIR, file.replace('shams_src_',''))];
  const p = candidates.find(x => existsSync(x));
  if (!p) throw new Error(`missing source file: ${file} (tried ${candidates.join(', ')})`);
  return JSON.parse(readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
}
function loadOpt(file) {
  const candidates = [join(DIR, file), join(DIR, 'shams_src_' + file), join(DIR, file.replace('shams_src_',''))];
  const p = candidates.find(x => existsSync(x));
  if (!p) return [];
  return JSON.parse(readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
}
function norm(v) { return String(v ?? '').trim(); }
function isBlank(v) { return v == null || norm(v) === ''; }
function decStr(v) {
  if (v == null || v === '') return '0';
  const s = String(v).trim();
  if (!/^-?\d+(\.\d+)?$/.test(s)) throw new Error(`bad decimal: ${v}`);
  return s;
}
function d(x) { return Number(decStr(x)); }
function roundHalfUp(n) { return Math.round(n); } // values are integer-like; residual handled explicitly
function toIntAmount(v) {
  const n = d(v);
  const r = Math.round(n);
  return { raw: n, rounded: r, frac: +(n - r).toFixed(6) };
}
function parseDate(v) {
  const s = norm(v);
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
  if (m) return new Date(Date.UTC(+m[1], +m[2]-1, +m[3], +m[4], +m[5], +m[6]));
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})\s*(AM|PM)?$/i);
  if (m) {
    let hh = +m[4]; const ap = (m[7]||'').toUpperCase();
    if (ap === 'PM' && hh < 12) hh += 12;
    if (ap === 'AM' && hh === 12) hh = 0;
    return new Date(Date.UTC(+m[3], +m[1]-1, +m[2], hh, +m[5], +m[6]));
  }
  const dt = new Date(s);
  return Number.isNaN(dt.getTime()) ? null : dt;
}
function isoDateOnly(v) { const dt = parseDate(v); return dt ? dt.toISOString().slice(0,10) : null; }
function isoDateTime(v) { const dt = parseDate(v); return dt ? dt.toISOString() : null; }

function hashRef(key) {
  // FNV-1a 32-bit -> positive int31
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  h = (h >>> 0) % 2147483647;
  return h === 0 ? 1 : h;
}

const SUFFIX = { '101': '4', '102': '5', '103': '6', '104': '7' };
function targetTermCode(raw) {
  const s = norm(raw);
  if (SUFFIX[s]) return `1400${SUFFIX[s]}`; // all prod students entryYear 1400
  if (s === '401') return '14001';
  if (s === '411') return '14011';
  if (/^\d{3}$/.test(s)) return `13${s}`;
  if (/^\d{4}$/.test(s) && s.startsWith('14')) return `140${s.slice(2)}`; // 1401->14001
  if (/^\d{4}$/.test(s)) return `1${s}`;
  return s;
}

function payTypeMeta(paymentTypeId, title) {
  const code = norm(paymentTypeId);
  const t = norm(title);
  // Keep depositType as Shams title (transcript uses it for sponsor/loan detection).
  // Only set payTypeCode when semantically compatible with Afaq PAY_TYPE_LABELS.
  const depositType = t || null;
  let payTypeCode = null;
  if (code === '0') payTypeCode = 0;
  else if (code === '1') payTypeCode = 1;
  else if (code === '2') payTypeCode = 2;
  else if (code === '6') payTypeCode = 201; // دستگاه کارتخوان
  else if (code === '102') payTypeCode = 102;
  else if (code === '108') payTypeCode = 108;
  // 3=وام تحصیلی,4=سهم بنیاد,5=بیمه,7=سفته,103/105/106 اینترنتی,107 چک تضمینی,-1 اصلاحیه => no safe Afaq code
  return { depositType, payTypeCode, codeStr: code };
}

function makeRefId(key, used) {
  let ref = hashRef(key);
  let n = 0;
  while (used.has(ref) && used.get(ref) !== key) {
    n++; ref = hashRef(key + '#'+n);
    if (n > 20) throw new Error(`referenceId collision unresolved for ${key}`);
  }
  used.set(ref, key);
  return ref;
}

function pushRow(rows, row, refKeys) {
  // row: {referenceId,transactionType,studentId,termId,amount,description,legacyRem,depositType,depositDate,payerName,payerNationalCode,receiptNo,voucherNo,payTypeCode,accountNo,cardNo,bankName,branchName,recorderCode,recorderName}
  const k = `${row.referenceId}|${row.transactionType}|${row.universityId}`;
  if (refKeys.has(k)) throw new Error(`duplicate ref key ${k} desc=${row.description}`);
  refKeys.set(k, row._key);
  rows.push(row);
}

const SHAMS_OPENING_DESC = 'تعدیل ماندهٔ اولیه%مبدأ SHAMS)';
const SHAMS_MARKER = '(مبدأ شمس)';

async function main() {
  if (UNI !== 4) throw new Error('this migration is scoped to Shams universityId=4 only');
  if (APPLY && !BACKUP) throw new Error('--apply requires --backup <file.jsonl>');

  const studentsAll = need('shams_src_students_all.json');
  const termsSrc = need('shams_src_terms.json');
  const stf = need('shams_src_student_term_fin.json');
  const payments = need('shams_src_payments.json');
  const additions = need('shams_src_student_additional.json');
  const discounts = need('shams_src_student_discounts.json');
  const paytypes = need('shams_src_paytypes.json');
  const logs = loadOpt('shams_src_paymentlogs.json');
  const totals = loadOpt('shams_src_student_total_fin.json');

  const localRequire = createRequire(join(process.cwd(), 'package.json'));
  const { Pool } = localRequire('pg');
  const dbUrl = args['db-url'] || process.env.DATABASE_URL;
  const pool = dbUrl ? new Pool({ connectionString: dbUrl }) : new Pool({
    host: args['db-host'] || process.env.PGHOST || '127.0.0.1',
    port: Number(args['db-port'] || process.env.PGPORT || 5432),
    user: args['db-user'] || process.env.PGUSER || 'afagh',
    password: args['db-pass'] || process.env.PGPASSWORD || process.env.POSTGRES_PASSWORD,
    database: args['db-name'] || process.env.PGDATABASE || 'afagh_db',
  });
  const q = (sql, params) => pool.query(sql, params);

  try {
    const { rows: dbRows } = await q('SELECT current_database() AS db, current_user AS usr');
    console.log(`DB=${dbRows[0]?.db} user=${dbRows[0]?.usr} UNI=${UNI} APPLY=${APPLY}`);

    const { rows: prodStudents } = await q(`SELECT id, "studentCode" FROM students WHERE "universityId"=$1 ORDER BY "studentCode"`, [UNI]);
    const prodStudentByCode = new Map();
    for (const s of prodStudents) prodStudentByCode.set(norm(s.studentCode), { id: Number(s.id), code: norm(s.studentCode) });
    console.log(`prod students uni4=${prodStudents.length}`);

    const { rows: prodTerms } = await q(`SELECT id, "termCode" AS code FROM academic_terms WHERE "universityId"=$1`, [UNI]);
    const prodTermByCode = new Map();
    for (const t of prodTerms) prodTermByCode.set(norm(t.code), Number(t.id));
    console.log(`prod terms uni4=${prodTerms.length}`);

    const { rows: openingRows } = await q(
      `SELECT id, "studentId", "termId", "transactionType", amount::text AS amount, description, "referenceId", "createdAt"::text AS "createdAt"
       FROM student_ledger
       WHERE "universityId"=$1 AND "referenceId" IS NULL AND "transactionType" IN ('CHARGE','CREDIT')
         AND description LIKE $2
       ORDER BY id`, [UNI, SHAMS_OPENING_DESC]);
    const { rows: allUni4 } = await q(`SELECT count(*)::int AS n FROM student_ledger WHERE "universityId"=$1`, [UNI]);
    const { rows: existingMarker } = await q(`SELECT count(*)::int AS n FROM student_ledger WHERE "universityId"=$1 AND (description LIKE $2 OR "legacyRem" LIKE '%SHAMS:%')`, [UNI, `%${SHAMS_MARKER}%`]);
    console.log(`existing uni4 ledger rows=${allUni4[0].n} openingRows=${openingRows.length} existingMarkerRows=${existingMarker[0].n}`);
    if (allUni4[0].n !== openingRows.length) {
      console.log('WARNING: uni4 has non-opening rows; only opening SHAMS rows will be deleted.');
    }

    const termById = new Map();
    for (const t of termsSrc) termById.set(norm(t.TermId), t);
    const srcByUserId = new Map();
    for (const s of studentsAll) srcByUserId.set(norm(s.StudentUserId), s);
    const paytypeById = new Map();
    for (const p of paytypes) paytypeById.set(norm(p.PaymentTypeId), norm(p.Title));

    const logsByKey = new Map();
    for (const l of logs) {
      const k = `${norm(l.ReceiptNumber)}|${Math.round(d(l.Amount))}|${isoDateOnly(l.PayDate)||''}`;
      if (!logsByKey.has(k)) logsByKey.set(k, []);
      logsByKey.get(k).push(l);
    }
    function pickLog(p) {
      const k = `${norm(p.ReceiptNumber)}|${Math.round(d(p.Amount))}|${isoDateOnly(p.PayDate)||''}`;
      const cand = logsByKey.get(k) || [];
      if (!cand.length) return null;
      return [...cand].sort((a,b)=> (String(a.LogTypeId)==='1'?1:0)-(String(b.LogTypeId)==='1'?1:0) || norm(a.CreateDate).localeCompare(norm(b.CreateDate)))[cand.length-1];
    }

    const rows = [];
    const refKeys = new Map();
    const usedRefs = new Map();
    const stats = {
      stfRows: 0, stfKeys: 0, stfStudents: new Set(),
      chargeFixedRows:0, chargeVarRows:0, chargeAddDetailRows:0, chargeAddAggRows:0,
      discAmountRows:0, discFixedRows:0, discVarRows:0,
      paymentRows:0, paymentSkippedNoStfStudent:0, paymentSkippedUnmapped:0, paymentSkippedInactive:0,
      orphanPayAlloc:0, fractionalPay:0,
      noStfStudentsWithPayments: new Map(), unmappedActivePayments:0,
      addMismatchKeys:0, addNoDetailKeys:0, addDetailKeys:0,
      zeroStfSkipped:0,
      missingProdTerm: new Set(), missingProdStudent: new Set(),
    };

    const stfByKey = new Map();
    const termsByCode = new Map();
    const seenTerm = new Set();
    for (const r of stf) {
      stats.stfRows++;
      const src = srcByUserId.get(norm(r.StudentId));
      if (!src) continue;
      const code = norm(src.StudentNumber);
      const prodStu = prodStudentByCode.get(code);
      if (!prodStu) { stats.missingProdStudent.add(code); continue; }
      const term = termById.get(norm(r.TermId));
      if (!term) throw new Error(`missing term for STF TermId=${r.TermId}`);
      const tc = targetTermCode(term.TermCode);
      const termId = prodTermByCode.get(tc);
      if (!termId) { stats.missingProdTerm.add(tc); continue; }
      const key = `${code}||${tc}`;
      if (!stfByKey.has(key)) stfByKey.set(key, { code, tc, termId, prodStudentId: prodStu.id, rows: [] });
      stfByKey.get(key).rows.push(r);
      stats.stfStudents.add(code);
      const sk = `${code}||${norm(term.TermCode)}`;
      if (!seenTerm.has(sk)) {
        seenTerm.add(sk);
        if (!termsByCode.has(code)) termsByCode.set(code, []);
        termsByCode.get(code).push({ raw: norm(term.TermCode), tc, termId, begin: parseDate(term.BeginDate), end: parseDate(term.EndDate) });
      }
    }
    stats.stfKeys = stfByKey.size;

    const addByKey = new Map();
    for (const r of additions) {
      const src = srcByUserId.get(norm(r.StudentId)); if (!src) continue;
      const code = norm(src.StudentNumber); if (!prodStudentByCode.has(code)) continue;
      const term = termById.get(norm(r.TermId)); if (!term) continue;
      const tc = targetTermCode(term.TermCode);
      const key = `${code}||${tc}`;
      if (!addByKey.has(key)) addByKey.set(key, []);
      addByKey.get(key).push(r);
    }
    const discByKey = new Map();
    for (const r of discounts) {
      const src = srcByUserId.get(norm(r.StudentId)); if (!src) continue;
      const code = norm(src.StudentNumber); if (!prodStudentByCode.has(code)) continue;
      const term = termById.get(norm(r.TermId)); if (!term) continue;
      const tc = targetTermCode(term.TermCode);
      const key = `${code}||${tc}`;
      if (!discByKey.has(key)) discByKey.set(key, []);
      discByKey.get(key).push(r);
    }

    let fracResiduals = [];
    for (const [key, g] of stfByKey.entries()) {
      const { code, tc, termId, prodStudentId, rows: srows } = g;
      const sum = (field) => srows.reduce((a,r)=>a + d(r[field]), 0);
      const rawFix = sum('FixTuitionAmount');
      const rawVar = sum('VariableTuitionAmount');
      const rawAdd = sum('AdditionalPaymentAmount');
      const rawD = sum('DiscountAmount');
      const rawF = sum('FixTuitionDiscount');
      const rawV = sum('VariableTuitionDiscount');

      const chargeParts = [];
      if (rawFix > 0) chargeParts.push({ tt:'TUITION_FIXED', raw: rawFix, desc:`شهریه ثابت — ترم ${tc} ${SHAMS_MARKER}`, legacyRem:`SHAMS:STF:${code}:${tc}:FIX` , _key:`SHAMS:CHARGE:${code}:${tc}:FIX` });
      if (rawVar > 0) chargeParts.push({ tt:'TUITION_VARIABLE', raw: rawVar, desc:`شهریه متغیر — ترم ${tc} ${SHAMS_MARKER}`, legacyRem:`SHAMS:STF:${code}:${tc}:VAR`, _key:`SHAMS:CHARGE:${code}:${tc}:VAR` });
      if (rawAdd > 0) {
        const drows = addByKey.get(key) || [];
        const dsum = drows.reduce((a,r)=>a+d(r.Amount),0);
        if (drows.length && Math.abs(dsum - rawAdd) < 0.001) {
          stats.addDetailKeys++;
          for (const dr of drows) {
            const amt = d(dr.Amount);
            if (amt <= 0) continue;
            const title = norm(dr.Title) || `کد ${norm(dr.Code)}`;
            chargeParts.push({ tt:'CHARGE', raw: amt, desc:`هزینه اضافی — ${title} — ترم ${tc} ${SHAMS_MARKER}`, legacyRem:`SHAMS:ADD:${norm(dr.StudentAdditionalPaymentId)}`, _key:`SHAMS:ADD:${norm(dr.StudentAdditionalPaymentId)}` });
            stats.chargeAddDetailRows++;
          }
        } else {
          if (drows.length) stats.addMismatchKeys++; else stats.addNoDetailKeys++;
          stats.chargeAddAggRows++;
          const titles = [...new Set(drows.map(x=>norm(x.Title)).filter(Boolean))].slice(0,5).join('؛ ');
          const note = drows.length ? ` | جزئیات منبع همخوان نبود (STF=${rawAdd} details=${dsum})` : ' | بدون ردیف جزئیات در منبع';
          chargeParts.push({ tt:'CHARGE', raw: rawAdd, desc:`هزینه‌های اضافی ترم ${tc} ${SHAMS_MARKER}`, legacyRem:`SHAMS:STF:${code}:${tc}:ADD${note}${titles ? ' | '+titles : ''}`, _key:`SHAMS:CHARGE:${code}:${tc}:ADD` });
        }
      }
      const targetCharge = Math.round(rawFix + rawVar + rawAdd);
      if (targetCharge > 0 || chargeParts.length) {
        let rounded = chargeParts.map(p => ({...p, amount: Math.round(p.raw)}));
        let cur = rounded.reduce((a,p)=>a+p.amount,0);
        let delta = targetCharge - cur;
        if (delta !== 0 && rounded.length) {
          let idx = rounded.findIndex(p=>p._key.endsWith(':ADD') && p.tt==='CHARGE');
          if (idx < 0) idx = rounded.reduce((best,_,ii,arr)=> arr[ii].amount>arr[best].amount?ii:best,0);
          rounded[idx].amount += delta;
          fracResiduals.push({ kind:'charge', key, delta, target:targetCharge, before:cur });
        }
        for (const p of rounded) {
          if (p.amount === 0) continue;
          if (p.amount < 0) throw new Error(`negative charge amount ${key} ${p._key}`);
          if (p.tt === 'TUITION_FIXED') stats.chargeFixedRows++;
          if (p.tt === 'TUITION_VARIABLE') stats.chargeVarRows++;
          const refId = makeRefId(p._key, usedRefs);
          pushRow(rows, {
            _key: p._key, universityId: UNI, referenceId: refId, transactionType: p.tt,
            studentId: prodStudentId, termId, amount: p.amount, description: p.desc, legacyRem: p.legacyRem,
            depositType:null, depositDate:null, payerName:null, payerNationalCode:null, receiptNo:null, voucherNo:null, payTypeCode:null, accountNo:null, cardNo:null, bankName:null, branchName:null, recorderCode:null, recorderName:null,
          }, refKeys);
        }
      } else {
        if (rawFix+rawVar+rawAdd+rawD+rawF+rawV === 0) stats.zeroStfSkipped++;
      }

      const discParts = [];
      if (rawD > 0) {
        const drows = (discByKey.get(key) || []).filter(x => !isBlank(x.Amount));
        const titles = [...new Set(drows.map(x=>norm(x.Title)).filter(Boolean))];
        discParts.push({ tt:'TUITION_BATES_AMOUNT', raw: rawD, desc:`تخفیف مبلغی ترم ${tc} ${SHAMS_MARKER}`, legacyRem: titles.join('؛ ') || null, _key:`SHAMS:DISC:${code}:${tc}:AMT` });
      }
      if (rawF > 0) {
        const drows = (discByKey.get(key) || []).filter(x => isBlank(x.Amount) && d(x.FixedPercent) > 0);
        const titles = [...new Set(drows.map(x=>norm(x.Title)).filter(Boolean))];
        discParts.push({ tt:'TUITION_BATES_FIXED', raw: rawF, desc:`تخفیف ثابت ترم ${tc} ${SHAMS_MARKER}`, legacyRem: titles.join('؛ ') || null, _key:`SHAMS:DISC:${code}:${tc}:FIX` });
      }
      if (rawV > 0) {
        const drows = (discByKey.get(key) || []).filter(x => isBlank(x.Amount) && d(x.VariablePercent) > 0);
        const titles = [...new Set(drows.map(x=>norm(x.Title)).filter(Boolean))];
        discParts.push({ tt:'TUITION_BATES_VARIABLE', raw: rawV, desc:`تخفیف متغیر ترم ${tc} ${SHAMS_MARKER}`, legacyRem: titles.join('؛ ') || null, _key:`SHAMS:DISC:${code}:${tc}:VAR` });
      }
      const targetDisc = Math.round(rawD + rawF + rawV);
      if (targetDisc > 0) {
        let rounded = discParts.map(p => ({...p, amount: Math.round(p.raw)}));
        let cur = rounded.reduce((a,p)=>a+p.amount,0);
        let delta = targetDisc - cur;
        if (delta !== 0 && rounded.length) {
          let idx = rounded.reduce((best,_,ii,arr)=> arr[ii].amount>arr[best].amount?ii:best,0);
          rounded[idx].amount += delta;
          fracResiduals.push({ kind:'discount', key, delta, target:targetDisc, before:cur });
        }
        for (const p of rounded) {
          if (p.amount === 0) continue;
          if (p.amount < 0) throw new Error(`negative discount amount ${key} ${p._key}`);
          if (p.tt === 'TUITION_BATES_AMOUNT') stats.discAmountRows++;
          if (p.tt === 'TUITION_BATES_FIXED') stats.discFixedRows++;
          if (p.tt === 'TUITION_BATES_VARIABLE') stats.discVarRows++;
          const refId = makeRefId(p._key, usedRefs);
          pushRow(rows, {
            _key: p._key, universityId: UNI, referenceId: refId, transactionType: p.tt,
            studentId: prodStudentId, termId, amount: p.amount, description: p.desc, legacyRem: p.legacyRem,
            depositType:null, depositDate:null, payerName:null, payerNationalCode:null, receiptNo:null, voucherNo:null, payTypeCode:null, accountNo:null, cardNo:null, bankName:null, branchName:null, recorderCode:null, recorderName:null,
          }, refKeys);
        }
      }
    }

    // PAYMENTS (active only). Conservative: only students that have STF rows in scope.
    function allocateTerm(code, payDate) {
      const tlist = termsByCode.get(code) || [];
      const dt = parseDate(payDate);
      if (!dt) return null;
      const inRange = tlist.filter(t => t.begin && t.end && t.begin <= dt && dt <= t.end);
      if (inRange.length) return inRange[0];
      let best = null, bestDist = null;
      for (const t of tlist) {
        if (!t.begin || !t.end) continue;
        const dist = dt < t.begin ? (t.begin - dt) : dt > t.end ? (dt - t.end) : 0;
        if (bestDist == null || dist < bestDist) { bestDist = dist; best = t; }
      }
      return best;
    }

    // global term windows for deterministic fallback allocation
    const globalTerms = [];
    for (const t of termsSrc) {
      const tc = targetTermCode(t.TermCode);
      const tid = prodTermByCode.get(tc);
      if (!tid) continue;
      const begin = parseDate(t.BeginDate); const end = parseDate(t.EndDate);
      if (!begin || !end || begin.getFullYear()<1900) continue;
      globalTerms.push({ tc, termId: tid, begin, end });
    }
    function allocateGlobal(payDate) {
      const dt = parseDate(payDate); if (!dt) return null;
      const inRange = globalTerms.filter(t => t.begin <= dt && dt <= t.end);
      if (inRange.length) return inRange[0];
      let best=null,bestDist=null;
      for (const t of globalTerms) {
        const dist = dt < t.begin ? (t.begin-dt) : dt > t.end ? (dt-t.end) : 0;
        if (bestDist==null || dist<bestDist){bestDist=dist;best=t;}
      }
      return best;
    }

    for (const p of payments) {
      if (String(p.IsActive) !== 'True') { stats.paymentSkippedInactive++; continue; }
      const src = srcByUserId.get(norm(p.UserId));
      if (!src) { stats.paymentSkippedUnmapped++; continue; }
      const code = norm(src.StudentNumber);
      const prodStu = prodStudentByCode.get(code);
      if (!prodStu) { stats.unmappedActivePayments++; continue; }
      const hasStf = stats.stfStudents.has(code);
      let noStf = false;
      if (!hasStf) {
        // user requested: include with explicit label (no STF charge rows exist in source)
        noStf = true;
        stats.paymentSkippedNoStfStudent++;
        const arr = stats.noStfStudentsWithPayments.get(code) || [];
        arr.push({ receipt: norm(p.ReceiptNumber), amount: d(p.Amount), payDate: isoDateOnly(p.PayDate), type: norm(p.PaymentTypeId) });
        stats.noStfStudentsWithPayments.set(code, arr);
      }
      let alloc = noStf ? allocateGlobal(p.PayDate) : allocateTerm(code, p.PayDate);
      if (!alloc && !noStf) alloc = allocateGlobal(p.PayDate);
      if (!alloc) {
        throw new Error(`no term allocation for payment student=${code} receipt=${p.ReceiptNumber} date=${p.PayDate}`);
      }
      if (!prodTermByCode.has(alloc.tc)) { stats.missingProdTerm.add(alloc.tc); continue; }

      const amtObj = toIntAmount(p.Amount);
      let amount = amtObj.rounded;
      if (Math.abs(amtObj.frac) > 0.0001) {
        stats.fractionalPay++;
        fracResiduals.push({ kind:'payment', key: norm(p.EducationPaymentId), delta: amtObj.frac, raw: p.Amount, rounded: amount });
        // keep rounded; we will report (only 1 known case 0.30 rial)
      }
      if (amount <= 0) continue;

      const ptTitle = paytypeById.get(norm(p.PaymentTypeId)) || '';
      const meta = payTypeMeta(p.PaymentTypeId, ptTitle);
      const log = pickLog(p);
      const description = noStf
        ? `پرداخت از سیستم قدیمی شمس — بدون ردیف شهریه ترمی (STF) — فیش ${norm(p.ReceiptNumber)}${ptTitle ? ` (${ptTitle})` : ''} ${SHAMS_MARKER}`
        : `پرداخت از سیستم قدیمی شمس — فیش ${norm(p.ReceiptNumber)}${ptTitle ? ` (${ptTitle})` : ''}`;
      const legacyParts = [];
      if (noStf) legacyParts.push('NO_STF_SOURCE=1');
      if (norm(p.Description)) legacyParts.push(`شرح منبع: ${norm(p.Description)}`);
      legacyParts.push(`SHAMS:PAY:${norm(p.EducationPaymentId)}`);
      if (norm(p.IsVerified) === 'True') legacyParts.push('verified=1'); else legacyParts.push('verified=0');
      const legacyRem = legacyParts.join(' | ');

      const refKey = `SHAMS:PAY:${norm(p.EducationPaymentId)}`;
      const refId = makeRefId(refKey, usedRefs);
      pushRow(rows, {
        _key: refKey, universityId: UNI, referenceId: refId, transactionType: 'PAYMENT',
        studentId: prodStu.id, termId: alloc.termId, amount, description, legacyRem,
        depositType: meta.depositType,
        depositDate: isoDateTime(p.PayDate),
        payerName: log ? (norm(log.PayerName) || null) : null,
        payerNationalCode: null,
        receiptNo: norm(p.ReceiptNumber) || null,
        voucherNo: null,
        payTypeCode: meta.payTypeCode,
        accountNo: null,
        cardNo: null,
        bankName: log ? (norm(log.BankAccountName) || null) : null,
        branchName: null,
        recorderCode: null,
        recorderName: log ? (norm(log.CreatorName) || null) : null,
      }, refKeys);
      stats.paymentRows++;
      // detect orphan (no STF term matched directly?) - we already allocated; count if student had no in-range match and fell back
      const pdt = parseDate(p.PayDate);
      const tlist = termsByCode.get(code) || [];
      const inRange = tlist.filter(t => t.begin && t.end && pdt && t.begin <= pdt && pdt <= t.end);
      if (!inRange.length) stats.orphanPayAlloc++;
    }

    // build summary
    const byType = {};
    for (const r of rows) byType[r.transactionType] = (byType[r.transactionType]||0)+1;
    const sumType = {};
    for (const r of rows) sumType[r.transactionType] = (sumType[r.transactionType]||0)+Number(r.amount);

    // compare to existing opening
    const openingByType = {};
    for (const r of openingRows) { openingByType[r.transactionType] = openingByType[r.transactionType]||{n:0,sum:0}; openingByType[r.transactionType].n++; openingByType[r.transactionType].sum += Number(r.amount); }

    // expected by same grouping as opening for reconciliation
    const expChargeSum = rows.filter(r=>['TUITION_FIXED','TUITION_VARIABLE','CHARGE','TUITION_CHARGE','SUBJECT_ADDITIVE','POS_REFUND','TUITION_ADJUST_DEC'].includes(r.transactionType)).reduce((a,r)=>a+Number(r.amount),0);
    const expCreditSum = rows.filter(r=>!['TUITION_FIXED','TUITION_VARIABLE','CHARGE','TUITION_CHARGE','SUBJECT_ADDITIVE','POS_REFUND','TUITION_ADJUST_DEC'].includes(r.transactionType)).reduce((a,r)=>a+Number(r.amount),0);
    const expPaySum = rows.filter(r=>r.transactionType==='PAYMENT').reduce((a,r)=>a+Number(r.amount),0);
    const expDiscSum = rows.filter(r=>r.transactionType.startsWith('TUITION_BATES')).reduce((a,r)=>a+Number(r.amount),0);

    // terms covered
    const termCodesCovered = new Set();
    for (const r of rows) {
      // map back via termId
    }
    const termIdToCode = new Map();
    for (const [code,id] of prodTermByCode.entries()) termIdToCode.set(id, code);
    for (const r of rows) termCodesCovered.add(termIdToCode.get(r.termId) || String(r.termId));

    const noStfPaySummary = [...stats.noStfStudentsWithPayments.entries()].map(([code, arr])=>({ code, count: arr.length, sum: arr.reduce((a,x)=>a+x.amount,0), sample: arr.slice(0,2) }));

    const report = {
      db: dbRows[0]?.db, uni: UNI, apply: APPLY,
      prodStudents: prodStudents.length, prodTerms: prodTerms.length,
      existingUni4Rows: allUni4[0].n, openingRows: openingRows.length, existingMarkerRows: existingMarker[0].n,
      source: { students: studentsAll.length, stf: stf.length, payments: payments.length, additions: additions.length, discounts: discounts.length, paytypes: paytypes.length, logs: logs.length, totals: totals.length },
      stats: {
        ...stats,
        stfStudents: stats.stfStudents.size,
        missingProdTerm: [...stats.missingProdTerm],
        missingProdStudent: [...stats.missingProdStudent],
        noStfStudentsWithPayments: noStfPaySummary,
      },
      built: { rows: rows.length, byType, sumType, expChargeSum, expCreditSum, expPaySum, expDiscSum, termsCovered: [...termCodesCovered].sort() },
      opening: openingByType,
      fracResiduals: fracResiduals.slice(0,50),
      notes: [
        'Active payments for mapped students with NO STF rows are INCLUDED with explicit NO_STF label (per user request) and allocated to nearest global term by PayDate; balance impact is source-backed but may be credit-heavy because STF charge rows are absent in source.',
        'StudentTotalFinancials totals-only/no-payment-row cases are not fabricated (reported separately by investigation).',
        'SpecialLessonTermTuitions/SpecialStudentTermTuitions are not imported (overlap with STF / not in existing opening).',
      ],
    };

    console.log('=== SUMMARY ===');
    console.log(JSON.stringify({ rows: rows.length, byType, sumType, expChargeSum, expCreditSum, opening: openingByType, openingCount: openingRows.length, markerRows: existingMarker[0].n, stfKeys: stats.stfKeys, stfStudents: stats.stfStudents.size, noStfStudentsWithPayments: noStfPaySummary.length, noStfPaymentsExcluded: stats.paymentSkippedNoStfStudent, orphanPayAlloc: stats.orphanPayAlloc, fractionalPay: stats.fractionalPay, missingProdTerm: [...stats.missingProdTerm], missingProdStudent: [...stats.missingProdStudent].slice(0,10) }, null, 2));

    if (REPORT) {
      mkdirSync(dirname(REPORT), { recursive: true });
      writeFileSync(REPORT, JSON.stringify(report, null, 2));
      console.log(`report: ${REPORT}`);
    }

    // preflight checks
    if (stats.missingProdTerm.length) throw new Error(`missing prod terms: ${[...stats.missingProdTerm].join(',')}`);
    if (stats.missingProdStudent.size) console.log(`WARN missing prod students for STF rows: ${[...stats.missingProdStudent].slice(0,10)}`);

    // idempotency: if opening rows are gone and marker rows match expected, no-op
    if (openingRows.length === 0 && existingMarker[0].n > 0) {
      console.log('No opening SHAMS rows remain and marker rows exist. Checking idempotency...');
      // rough idempotency: count by type
      const { rows: markerByType } = await q(`SELECT "transactionType", count(*)::int n, sum(amount)::bigint s FROM student_ledger WHERE "universityId"=$1 AND (description LIKE $2 OR "legacyRem" LIKE '%SHAMS:%') GROUP BY 1 ORDER BY 1`, [UNI, `%${SHAMS_MARKER}%`]);
      console.log('existing marker by type:', markerByType);
      console.log('expected by type:', byType, sumType);
      const same = markerByType.length === Object.keys(byType).length && markerByType.every(r => byType[r.transactionType] === r.n && String(sumType[r.transactionType]) === String(r.s));
      if (same) {
        console.log('IDEMPOTENT: already migrated (counts/sums match). Nothing to do.');
        return;
      }
      console.log('Marker rows exist but do not match expected. Manual review required.');
      if (APPLY) throw new Error('refusing to apply: marker rows exist but mismatch expected');
      return;
    }

    if (!APPLY) {
      console.log('DRY-RUN only. No changes written. Use --apply --backup <file.jsonl> to execute.');
      return;
    }

    // APPLY
    mkdirSync(dirname(BACKUP), { recursive: true });
    const backupLines = openingRows.map(r => JSON.stringify({ kind:'opening', ...r }));
    // also backup any existing marker rows if any (shouldn't be)
    if (existingMarker[0].n > 0) {
      const { rows: markerRows } = await q(`SELECT * FROM student_ledger WHERE "universityId"=$1 AND (description LIKE $2 OR "legacyRem" LIKE '%SHAMS:%')`, [UNI, `%${SHAMS_MARKER}%`]);
      for (const r of markerRows) backupLines.push(JSON.stringify({ kind:'marker_existing', ...r }));
    }
    writeFileSync(BACKUP, backupLines.join('\n') + (backupLines.length?'\n':''));
    console.log(`backup written: ${BACKUP} (${backupLines.length} rows)`);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      // lock-ish check
      const { rows: chk } = await client.query(`SELECT count(*)::int AS n FROM student_ledger WHERE "universityId"=$1 AND "referenceId" IS NULL AND "transactionType" IN ('CHARGE','CREDIT') AND description LIKE $2`, [UNI, SHAMS_OPENING_DESC]);
      if (Number(chk[0].n) !== openingRows.length) throw new Error(`opening row count changed during run: expected ${openingRows.length} got ${chk[0].n}`);

      const del = await client.query(
        `DELETE FROM student_ledger WHERE "universityId"=$1 AND "referenceId" IS NULL AND "transactionType" IN ('CHARGE','CREDIT') AND description LIKE $2`,
        [UNI, SHAMS_OPENING_DESC]
      );
      console.log(`deleted opening rows: ${del.rowCount}`);

      // insert new rows in chunks
      let inserted = 0;
      for (let i = 0; i < rows.length; i += CHUNK) {
        const chunk = rows.slice(i, i+CHUNK);
        const values = [];
        const params = [];
        let p = 1;
        for (const r of chunk) {
          params.push(r.studentId, r.termId, r.transactionType, r.amount, r.description, r.referenceId, r.universityId, r.depositType, r.depositDate, r.payerName, r.payerNationalCode, r.receiptNo, r.voucherNo, r.payTypeCode, r.accountNo, r.cardNo, r.bankName, r.branchName, r.recorderCode, r.recorderName, r.legacyRem);
          values.push(`($${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++},$${p++})`);
        }
        const sql = `INSERT INTO student_ledger
          ("studentId","termId","transactionType",amount,description,"referenceId","universityId","depositType","depositDate","payerName","payerNationalCode","receiptNo","voucherNo","payTypeCode","accountNo","cardNo","bankName","branchName","recorderCode","recorderName","legacyRem")
          VALUES ${values.join(',')}`;
        const res = await client.query(sql, params);
        inserted += res.rowCount || 0;
        if (inserted % 5000 < CHUNK || i + CHUNK >= rows.length) console.log(`inserted ${inserted}/${rows.length}`);
      }

      // verify
      const { rows: after } = await client.query(`SELECT "transactionType", count(*)::int n, sum(amount)::bigint s FROM student_ledger WHERE "universityId"=$1 AND (description LIKE $2 OR "legacyRem" LIKE '%SHAMS:%') GROUP BY 1 ORDER BY 1`, [UNI, `%${SHAMS_MARKER}%`]);
      console.log('after insert by type:', after);
      const { rows: leftOpening } = await client.query(`SELECT count(*)::int n FROM student_ledger WHERE "universityId"=$1 AND "referenceId" IS NULL AND "transactionType" IN ('CHARGE','CREDIT') AND description LIKE $2`, [UNI, SHAMS_OPENING_DESC]);
      if (Number(leftOpening[0].n) !== 0) throw new Error(`opening rows still remain: ${leftOpening[0].n}`);

      // final compare
      const afterMap = new Map(after.map(r=>[r.transactionType, {n:Number(r.n),s:String(r.s)}]));
      for (const [tt,n] of Object.entries(byType)) {
        const got = afterMap.get(tt);
        if (!got || got.n !== n || got.s !== String(sumType[tt])) {
          // debug: find missing rows for this type
          const { rows: dbRows2 } = await client.query(`SELECT "referenceId", amount::text AS amount, description, "legacyRem" FROM student_ledger WHERE "universityId"=$1 AND "transactionType"=$2 AND (description LIKE $3 OR "legacyRem" LIKE '%SHAMS:%')`, [UNI, tt, `%${SHAMS_MARKER}%`]);
          const dbSet = new Set(dbRows2.map(r=>String(r.referenceId)));
          const expected = rows.filter(r=>r.transactionType===tt);
          const missing = expected.filter(r=>!dbSet.has(String(r.referenceId)));
          console.log('MISSING SAMPLE', tt, missing.length, JSON.stringify(missing.slice(0,5).map(r=>({_key:r._key,referenceId:r.referenceId,amount:r.amount,legacyRem:(r.legacyRem||'').slice(0,120),description:(r.description||'').slice(0,120)}))));
          // also check if they exist at all
          if (missing.length) {
            const ids = missing.slice(0,10).map(r=>r.referenceId);
            const { rows: exist } = await client.query(`SELECT id,"referenceId","transactionType",amount::text,description,"legacyRem" FROM student_ledger WHERE "universityId"=$1 AND "referenceId" = ANY($2::int[])`, [UNI, ids]);
            console.log('EXISTING BY REF', JSON.stringify(exist));
          }
          throw new Error(`post-insert mismatch for ${tt}: expected ${n}/${sumType[tt]} got ${JSON.stringify(got)}`);
        }
      }

      await client.query('COMMIT');
      console.log(`COMMIT OK. deleted=${del.rowCount} inserted=${inserted}`);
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
