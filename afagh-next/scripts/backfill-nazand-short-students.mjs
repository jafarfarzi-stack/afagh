#!/usr/bin/env node
/**
 * پر کردن اطلاعات هویتی/پرونده‌ای ۲۹ دانشجوی «کد کوتاه» نازند (طول کد ≤ ۶)
 * از منبع UEMS نازند: MAININFO + Std_info_1 (خروجی export_nazand_short*.ps1).
 *
 * چرا این ۲۹ نفر؟ این ردیف‌ها در آفاق دانشجو هستند ولی همهٔ فیلدهای هویتی‌شان
 * خالی است (کد ملی/نام پدر/جنسیت/شناسنامه/موبایل) و رشته/مقطع هم ندارند؛
 * چون خط لولهٔ مهاجرت کدهای کمتر از ۷ رقم را رد می‌کند. منبع درست کد ملی،
 * Std_info_1.NationalCode است (MAININFO.IDNO برای قدیمی‌ترها شمارهٔ شناسنامهٔ
 * کوتاه است؛ برای جدیدترها ۱۰ رقمی و برابر کد ملی). نگاشت‌ها عیناً همان
 * scripts/lib/sama-student-fields.mjs و import-new-master.mjs هستند.
 *
 * ایمنی:
 *   ▸ پیش‌فرض dry-run است؛ نوشتن فقط با --apply.
 *   ▸ فقط «خانه‌های خالی» پر می‌شوند؛ هیچ مقدار پرشده‌ای بازنویسی نمی‌شود،
 *     به‌جز degreeLevelId که مقدار پیش‌فرض ۱۷ بوده و با مقطع رشتهٔ منبع
 *     (major.degreeLevelId — مطابق همهٔ دانشجویان عادی همان رشته) اصلاح می‌شود.
 *   ▸ کد ملی فقط وقتی نوشته می‌شود که چک‌سام معتبر باشد، کاربر فعلی کد ملی
 *     نداشته باشد و شاخص کور آن کد نزد هیچ کاربر دیگری در کل سامانه نباشد.
 *   ▸ قبل از هر UPDATE بکاپ JSONL از مقادیر «قبل» در --backup نوشته می‌شود.
 *   ▸ روی خطا کل تراکنش rollback می‌شود. اجرای دوباره هیچ تغییری نمی‌دهد.
 *
 * اجرا (داخل کانتینر afagh_app):
 *   node scripts/backfill-nazand-short-students.mjs --dir /tmp/nazand-short
 *   node scripts/backfill-nazand-short-students.mjs --dir /tmp/nazand-short --apply
 */
import { createCipheriv, createHmac, randomBytes, scryptSync } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import pg from 'pg';
import {
  LIMITS, clip, entryDateFromSama, mapCourseType, mapMilitaryNezam, mapNationality,
  mapNativeBoomi, mapQuotaSahm, mapTrainingMethod,
} from './lib/sama-student-fields.mjs';

const { Pool } = pg;
const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith('--')) {
    const k = a.slice(2);
    args[k] = (process.argv[i + 1] && !process.argv[i + 1].startsWith('--')) ? process.argv[++i] : 'true';
  }
}
const DIR = args.dir || '/tmp/nazand-short';
const UNI = Number(args.uni || 5);
const APPLY = args.apply === 'true';
const MAX_LEN = Number(args['max-len'] || 6);
const IDENTITY_FILE = args.identity || 'identity.json';
const MAININFO_FILE = args.maininfo || 'maininfo.json';
const STAMP = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
const BACKUP = args.backup || `${DIR}/backup-nazand-short-${STAMP}.jsonl`;
const REPORT = args.report || `${DIR}/report-nazand-short-${STAMP}.json`;

// ── قرارداد PII (همان src/lib/pii.ts و scripts/repair-national-codes-relink.mjs) ──
const PII_SALT = 'afagh:pii:v1';
const SCRYPT_OPTS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
function deriveKey(raw) {
  const v = String(raw || '').trim();
  if (/^[0-9a-fA-F]{64}$/.test(v)) return Buffer.from(v, 'hex');
  return scryptSync(v, PII_SALT, 32, SCRYPT_OPTS);
}
if (!process.env.AFAGH_PII_KEY) {
  console.error('AFAGH_PII_KEY تنظیم نشده است — اجرا متوقف شد.');
  process.exit(1);
}
const piiKey = deriveKey(process.env.AFAGH_PII_KEY);
const BLIND_KEY = createHmac('sha256', piiKey).update(`${PII_SALT}:blind-index`).digest();

function normalizeDigits(v) {
  const fa = '۰۱۲۳۴۵۶۷۸۹';
  const ar = '٠١٢٣٤٥٦٧٨٩';
  return String(v ?? '')
    .replace(/[۰-۹]/g, (d) => String(fa.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(ar.indexOf(d)))
    .trim();
}
function normalizeNc(v) {
  return normalizeDigits(v).replace(/[\s\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/[‐‑‒–—―−-]/g, '');
}
function ncValid(nc) {
  const n = normalizeNc(nc);
  if (!/^\d{10}$/.test(n) || /^(\d)\1{9}$/.test(n)) return false;
  const c = Number(n[9]);
  const s = n.slice(0, 9).split('').reduce((a, d, i) => a + Number(d) * (10 - i), 0);
  const r = s % 11;
  return (r < 2 && c === r) || (r >= 2 && c === 11 - r);
}
function blindIndex(nc) {
  return createHmac('sha256', BLIND_KEY).update(`v1|users.nationalCode|${normalizeNc(nc)}`, 'utf8').digest('hex');
}
function encryptPii(plain) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', piiKey, iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return `v1:${iv.toString('hex')}:${c.getAuthTag().toString('hex')}:${enc.toString('hex')}`;
}

/** جنسیت از SEX سما: 1=زن، 2=مرد (همان genderFromSex در import-new-master). */
function genderFromSex(sex) {
  const v = String(sex ?? '').trim();
  if (v === '1') return 'FEMALE';
  if (v === '2') return 'MALE';
  return null;
}
function isBlank(v) {
  return v == null || (typeof v === 'string' && v.trim() === '');
}
/** موبایل ایرانی را به قالب 11 رقمی 09xxxxxxxxx نرمال می‌کند؛ نامعتبر ⇒ null. */
function normalizeMobile(v) {
  let d = normalizeDigits(v).replace(/[^\d+]/g, '');
  if (!d) return null;
  if (d.startsWith('+98')) d = '0' + d.slice(3);
  else if (d.startsWith('0098')) d = '0' + d.slice(4);
  else if (/^98\d{10}$/.test(d)) d = '0' + d.slice(2);
  else if (/^9\d{9}$/.test(d)) d = '0' + d;
  d = d.replace(/\D/g, '');
  return /^09\d{9}$/.test(d) ? d : null;
}
/** رشته شبیه موبایل است؟ (در UEMS گاهی موبایل در ستون آدرس ذخیره شده) */
function looksLikeMobile(v) {
  const raw = normalizeDigits(v).trim();
  if (!raw) return false;
  if (/\s/.test(raw) || raw.length > 20) return false;
  return normalizeMobile(raw) != null && /^[+\d\s-]+$/.test(raw);
}
function loadJson(file) {
  const p = file.startsWith('/') ? file : `${DIR}/${file}`;
  if (!existsSync(p)) throw new Error(`فایل منبع یافت نشد: ${p}`);
  const j = JSON.parse(readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
  return Array.isArray(j) ? j : [j];
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgres://afagh:afagh@localhost:5432/afagh_db' });

async function main() {
  const identityRows = loadJson(IDENTITY_FILE);
  const mainRows = loadJson(MAININFO_FILE);
  const identityByCode = new Map(identityRows.map((r) => [String(r.STNO ?? '').trim(), r]));
  const mainByCode = new Map(mainRows.map((r) => [String(r.STNO ?? '').trim(), r]));

  const { rows: dbRows } = await pool.query('SELECT current_database() AS db');
  const dbName = dbRows[0]?.db || '?';

  const { rows: students } = await pool.query(`
    SELECT s.id AS "sid", s."studentCode" AS "code", s."userId" AS "uid",
           s."majorId" AS "majorId", s."degreeLevelId" AS "degreeLevelId",
           s."graduateDegreeLevelId" AS "graduateDegreeLevelId", s."entryDate"::text AS "entryDate",
           s."quotaType" AS "quotaType", s."trainingMethod" AS "trainingMethod",
           s."studyingMode" AS "studyingMode", s."nativeType" AS "nativeType",
           s."scholarshipType" AS "scholarshipType", s."homeTell" AS "homeTell",
           s."totalAverage"::text AS "totalAverage", s."militaryStatus" AS "militaryStatus",
           s."militaryExemptionNo" AS "militaryExemptionNo",
           u."fatherName" AS "fatherName", u.gender AS "gender", u."birthCertNo" AS "birthCertNo",
           u."placeOfBirth" AS "placeOfBirth", u."placeOfIssue" AS "placeOfIssue",
           u.address AS "address", u."postalCode" AS "postalCode", u.mobile AS "mobile",
           u.email AS "email", u.nationality AS "nationality",
           u."nationalCodeEnc" AS "nationalCodeEnc", u."nationalCodeBlindIndex" AS "nationalCodeBlindIndex"
    FROM students s JOIN users u ON u.id = s."userId"
    WHERE s."universityId" = $1 AND length(s."studentCode") <= $2
    ORDER BY s."studentCode"`, [UNI, MAX_LEN]);

  const { rows: majorRows } = await pool.query(
    `SELECT id, "majorCode", "degreeLevelId", name FROM majors WHERE "universityId" = $1`, [UNI]);
  const majorByCode = new Map(majorRows.map((m) => [String(m.majorCode ?? '').trim(), m]));

  const { rows: userBlinds } = await pool.query(
    `SELECT id, "nationalCodeBlindIndex" AS blind FROM users WHERE "nationalCodeBlindIndex" IS NOT NULL`);
  const blindOwners = new Map();
  for (const r of userBlinds) {
    if (!blindOwners.has(r.blind)) blindOwners.set(r.blind, []);
    blindOwners.get(r.blind).push(r.id);
  }

  const plans = [];
  const warnings = [];
  let sourceMissing = 0;

  for (const s of students) {
    const code = String(s.code ?? '').trim();
    const ident = identityByCode.get(code);
    const mainRow = mainByCode.get(code);
    if (!ident || !mainRow) {
      sourceMissing++;
      warnings.push(`${code}: در منبع MAININFO/IDENTITY نیست — رد شد`);
      continue;
    }
    const uBefore = {};
    const sBefore = {};
    const uSet = {};
    const sSet = {};

    // ── کد ملی (Std_info_1؛ fallback: IDNO ده‌رقمی معتبر) ──
    const idno = normalizeNc(mainRow.IDNO);
    const sourceNcRaw = normalizeNc(ident.NationalCode) || (/^\d{10}$/.test(idno) ? idno : '');
    if (!ncValid(sourceNcRaw)) {
      warnings.push(`${code}: کد ملی منبع نامعتبر (${ident.NationalCode || mainRow.IDNO || 'خالی'}) — کد ملی نوشته نشد`);
    } else {
      const desiredBlind = blindIndex(sourceNcRaw);
      const hasEnc = !isBlank(s.nationalCodeEnc);
      const hasBlind = !isBlank(s.nationalCodeBlindIndex);
      if (s.nationalCodeBlindIndex === desiredBlind) {
        // از قبل درست است (idempotent)
      } else if (hasEnc || hasBlind) {
        warnings.push(`${code}: کاربر کد ملی دیگری دارد — بازنویسی نشد`);
      } else {
        const owners = (blindOwners.get(desiredBlind) || []).filter((id) => id !== s.uid);
        if (owners.length) {
          warnings.push(`${code}: شاخص کور کد ملی ${sourceNcRaw} متعلق به کاربر دیگر (${owners.join(',')}) است — نوشته نشد`);
        } else {
          uBefore.nationalCodeEnc = s.nationalCodeEnc;
          uBefore.nationalCodeBlindIndex = s.nationalCodeBlindIndex;
          uSet.nationalCodeEnc = encryptPii(sourceNcRaw);
          uSet.nationalCodeBlindIndex = desiredBlind;
        }
      }
    }

    // ── کاربر: جنسیت / نام پدر / شناسنامه / تماس / نشانی / ملیت ──
    if (isBlank(s.gender)) {
      const g = genderFromSex(mainRow.SEX);
      if (g) { uBefore.gender = s.gender; uSet.gender = g; }
    }
    if (isBlank(s.fatherName) && !isBlank(mainRow.NAMEP)) {
      const v = clip(mainRow.NAMEP, LIMITS.fatherName);
      if (v) { uBefore.fatherName = s.fatherName; uSet.fatherName = v; }
    }
    if (isBlank(s.birthCertNo) && !isBlank(ident.BirthCertificateNo)) {
      const v = clip(ident.BirthCertificateNo, LIMITS.birthCertNo);
      if (v) { uBefore.birthCertNo = s.birthCertNo; uSet.birthCertNo = v; }
    }
    const identMobile = normalizeMobile(ident.Mobile);
    const addrFromIdent = isBlank(ident.Address) ? '' : String(ident.Address).trim();
    const addrFromMain = isBlank(mainRow.ADDRESS) ? '' : String(mainRow.ADDRESS).trim();
    const mobileFromLegacyAddress = looksLikeMobile(addrFromIdent)
      ? normalizeMobile(addrFromIdent)
      : (looksLikeMobile(addrFromMain) ? normalizeMobile(addrFromMain) : null);
    const desiredMobile = identMobile || mobileFromLegacyAddress;
    if (isBlank(s.mobile) && desiredMobile) {
      uBefore.mobile = s.mobile; uSet.mobile = desiredMobile;
    }
    const desiredAddress = [addrFromIdent, addrFromMain]
      .find((v) => v && v.length > 5 && !looksLikeMobile(v)) || '';
    if (isBlank(s.address) && desiredAddress) {
      const v = clip(desiredAddress, LIMITS.address);
      if (v) { uBefore.address = s.address; uSet.address = v; }
    }
    if (isBlank(s.postalCode) && !isBlank(ident.PostalCode)) {
      const v = normalizeDigits(ident.PostalCode).replace(/\D/g, '').slice(0, 10);
      if (v) { uBefore.postalCode = s.postalCode; uSet.postalCode = v; }
    }
    if (isBlank(s.email) && !isBlank(ident.Email) && /^[^@\s]+@[^@\s]+$/.test(String(ident.Email).trim())) {
      uBefore.email = s.email; uSet.email = String(ident.Email).trim().slice(0, 150);
    }
    const place = String(ident.CertificatePlace || ident.LastCertifyPlace || '').trim();
    if (isBlank(s.placeOfBirth) && place) { uBefore.placeOfBirth = s.placeOfBirth; uSet.placeOfBirth = place.slice(0, 150); }
    if (isBlank(s.placeOfIssue) && place) { uBefore.placeOfIssue = s.placeOfIssue; uSet.placeOfIssue = place.slice(0, 150); }
    const isIranian = ['1', 'true', 'yes'].includes(String(mainRow.isIranian ?? '').trim().toLowerCase());
    const nat = mapNationality(isIranian ? '1' : mainRow.isIranian, mainRow.Nationality);
    if (isBlank(s.nationality) && nat) { uBefore.nationality = s.nationality; uSet.nationality = nat; }

    // ── دانشجو: رشته/مقطع / تاریخ ورود / سهمیه / ... ──
    let finalDegreeLevelId = s.degreeLevelId;
    const reshte = String(mainRow.RESHTE ?? '').trim();
    if (isBlank(s.majorId)) {
      const major = majorByCode.get(reshte);
      if (!major) {
        warnings.push(`${code}: رشتهٔ منبع (${reshte || 'خالی'}) در majors دانشگاه ${UNI} یافت نشد`);
      } else {
        sBefore.majorId = s.majorId; sSet.majorId = major.id;
        if (major.degreeLevelId != null && Number(s.degreeLevelId) !== Number(major.degreeLevelId)) {
          // مقدار ۱۷ پیش‌فرض مهاجرت قدیمی است؛ مقطع درست از خود رشتهٔ منبع می‌آید.
          sBefore.degreeLevelId = s.degreeLevelId; sSet.degreeLevelId = major.degreeLevelId;
          finalDegreeLevelId = major.degreeLevelId;
        }
      }
    }
    if (isBlank(s.graduateDegreeLevelId) && finalDegreeLevelId != null) {
      sBefore.graduateDegreeLevelId = s.graduateDegreeLevelId; sSet.graduateDegreeLevelId = finalDegreeLevelId;
    }
    if (isBlank(s.entryDate)) {
      const ed = entryDateFromSama(mainRow.Startdate, s.entryYear, s.entryTerm);
      if (ed) { sBefore.entryDate = s.entryDate; sSet.entryDate = ed; }
    }
    const quota = mapQuotaSahm(mainRow.SAHMN);
    if (quota && (isBlank(s.quotaType) || (String(s.quotaType).trim() === 'NORMAL' && quota !== 'NORMAL'))) {
      sBefore.quotaType = s.quotaType; sSet.quotaType = quota;
    }
    const tm = mapTrainingMethod(mainRow.TraningMethodId);
    if (isBlank(s.trainingMethod) && tm) { sBefore.trainingMethod = s.trainingMethod; sSet.trainingMethod = tm; }
    const sm = mapCourseType(mainRow.COURSTYPE);
    if (isBlank(s.studyingMode) && sm) { sBefore.studyingMode = s.studyingMode; sSet.studyingMode = sm; }
    const nt = mapNativeBoomi(mainRow.BOOMI);
    if (isBlank(s.nativeType) && nt != null) { sBefore.nativeType = s.nativeType; sSet.nativeType = nt; }
    const sch = String(mainRow.ScholarshipRef ?? '').trim();
    if (isBlank(s.scholarshipType) && sch && sch !== '0') {
      sBefore.scholarshipType = s.scholarshipType; sSet.scholarshipType = clip(sch, LIMITS.scholarshipType);
    }
    const ht = String(mainRow.HOMETELL ?? '').trim();
    if (isBlank(s.homeTell) && ht && ht !== '0') {
      sBefore.homeTell = s.homeTell; sSet.homeTell = clip(ht, LIMITS.homeTell);
    }
    if (isBlank(s.totalAverage)) {
      const avg = Number(mainRow.TotalAvg);
      if (Number.isFinite(avg) && avg > 0) { sBefore.totalAverage = s.totalAverage; sSet.totalAverage = avg; }
    }
    const ms = mapMilitaryNezam(mainRow.NEZAM);
    if (isBlank(s.militaryStatus) && ms) {
      sBefore.militaryStatus = s.militaryStatus; sSet.militaryStatus = clip(ms, LIMITS.militaryStatus);
    }
    const mex = String(mainRow.MoafiatNumber ?? '').trim();
    if (isBlank(s.militaryExemptionNo) && mex && mex !== '0') {
      sBefore.militaryExemptionNo = s.militaryExemptionNo;
      sSet.militaryExemptionNo = clip(mex, LIMITS.militaryExemptionNo);
    }

    const uCols = Object.keys(uSet);
    const sCols = Object.keys(sSet);
    if (uCols.length || sCols.length) {
      plans.push({ sid: s.sid, uid: s.uid, code, uSet, sSet, uBefore, sBefore });
    }
  }

  const fieldCounts = {};
  for (const p of plans) {
    for (const k of Object.keys(p.uSet)) fieldCounts[`users.${k}`] = (fieldCounts[`users.${k}`] || 0) + 1;
    for (const k of Object.keys(p.sSet)) fieldCounts[`students.${k}`] = (fieldCounts[`students.${k}`] || 0) + 1;
  }

  const report = {
    generatedAt: new Date().toISOString(), database: dbName, universityId: UNI, maxCodeLen: MAX_LEN,
    apply: APPLY, scopeStudents: students.length, sourceIdentityRows: identityRows.length,
    sourceMaininfoRows: mainRows.length, sourceMissing,
    studentsWithChanges: plans.length, fieldCounts, warnings,
    plans: plans.map(({ sid, uid, code, uSet, sSet, uBefore, sBefore }) => ({
      sid, uid, code,
      users: Object.keys(uSet).length ? { before: uBefore, after: uSet } : null,
      students: Object.keys(sSet).length ? { before: sBefore, after: sSet } : null,
    })),
  };

  console.log(`پایگاه‌داده: ${dbName} | دانشگاه: ${UNI} | دانشجویان با کد ≤ ${MAX_LEN}: ${students.length}`);
  console.log(`منبع: identity=${identityRows.length} maininfo=${mainRows.length} | بدون منبع: ${sourceMissing}`);
  console.log(`نیازمند تغییر: ${plans.length} دانشجو`);
  for (const [k, v] of Object.entries(fieldCounts).sort()) console.log(`  ${k}: ${v}`);
  if (warnings.length) {
    console.log(`هشدارها (${warnings.length}):`);
    for (const w of warnings) console.log(`  - ${w}`);
  }
  for (const { code, uSet, sSet } of plans.slice(0, 5)) {
    console.log(`نمونه ${code}: users=[${Object.keys(uSet).join(',')}] students=[${Object.keys(sSet).join(',')}]`);
  }

  if (APPLY) {
    mkdirSync(dirname(BACKUP), { recursive: true });
    const lines = plans.map((p) => JSON.stringify({
      at: new Date().toISOString(), table: 'users+students', userId: p.uid, studentId: p.sid,
      studentCode: p.code, users: p.uBefore, students: p.sBefore,
      changedUsers: Object.keys(p.uSet), changedStudents: Object.keys(p.sSet),
    }));
    // بکاپ پیش از هر نوشتن (حتی اگر plans خالی باشد، فایل خالی نوشته نمی‌شود)
    if (plans.length) writeFileSync(BACKUP, lines.join('\n') + '\n', 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const p of plans) {
        const uCols = Object.keys(p.uSet);
        if (uCols.length) {
          const sets = uCols.map((c, i) => `"${c}" = $${i + 2}`).join(', ');
          await client.query(`UPDATE users SET ${sets} WHERE id = $1`, [p.uid, ...uCols.map((c) => p.uSet[c])]);
        }
        const sCols = Object.keys(p.sSet);
        if (sCols.length) {
          const sets = sCols.map((c, i) => `"${c}" = $${i + 2}`).join(', ');
          await client.query(`UPDATE students SET ${sets} WHERE id = $1`, [p.sid, ...sCols.map((c) => p.sSet[c])]);
        }
      }
      await client.query('COMMIT');
      console.log(`اعمال شد: ${plans.length} دانشجو | بکاپ: ${plans.length ? BACKUP : '(بدون تغییر)'}`);
    } catch (e) {
      await client.query('ROLLBACK');
      console.error('خطا در اعمال — کل تراکنش برگشت خورد:', e.message);
      throw e;
    } finally {
      client.release();
    }
  } else {
    console.log('حالت dry-run — هیچ تغییری اعمال نشد. برای اعمال: --apply');
  }

  mkdirSync(dirname(REPORT), { recursive: true });
  writeFileSync(REPORT, JSON.stringify(report, null, 2), 'utf8');
  console.log(`گزارش: ${REPORT}`);
  await pool.end();
}

main().catch(async (e) => {
  console.error(e);
  try { await pool.end(); } catch {}
  process.exit(1);
});
