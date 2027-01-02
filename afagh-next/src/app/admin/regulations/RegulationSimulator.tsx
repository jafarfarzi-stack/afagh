'use client';

import { useMemo, useState } from 'react';
import { DEFAULT_BACHELOR_REGULATION_1403, type RegulationConfig } from '@/lib/regulations-types';

const faNum = (n: any) =>
 n === null || n === undefined ? '—' : String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

/** تب ۶ آیین‌نامه‌ها: شبیه‌ساز زندهٔ موتور آیین‌نامه‌ها (Sandbox). */
export default function RegulationSimulator({ formConfig }: { formConfig: RegulationConfig }) {
 // ════════════════════════════════════════════════════════════════════════════
 // SIMULATOR STATE
 // ════════════════════════════════════════════════════════════════════════════
 const [simPassedUnits, setSimPassedUnits] = useState<number>(132);
 const [simTotalUnits, setSimTotalUnits] = useState<number>(140);
 const [simPrevGpa, setSimPrevGpa] = useState<number>(11.2);
 const [simProbationCount, setSimProbationCount] = useState<number>(2);
 const [simSemesters, setSimSemesters] = useState<number>(7);
 const [simIsSummer, setSimIsSummer] = useState<boolean>(true);
 const [simQuota, setSimQuota] = useState<'NORMAL' | 'SHAHED_ISARGAR' | 'ELITE'>('NORMAL');

 const simResults = useMemo(() => {
 const rem = Math.max(0, simTotalUnits - simPassedUnits);
 const cfg = {
 ...DEFAULT_BACHELOR_REGULATION_1403,
 ...(formConfig || {}),
 probation_and_tenure: {
 ...DEFAULT_BACHELOR_REGULATION_1403.probation_and_tenure,
 ...(formConfig?.probation_and_tenure || {}),
 },
 regular_term_rules: {
 ...DEFAULT_BACHELOR_REGULATION_1403.regular_term_rules,
 ...(formConfig?.regular_term_rules || {}),
 },
 summer_term_rules: {
 ...DEFAULT_BACHELOR_REGULATION_1403.summer_term_rules,
 ...(formConfig?.summer_term_rules || {}),
 },
 graduating_term_rules: {
 ...DEFAULT_BACHELOR_REGULATION_1403.graduating_term_rules,
 ...(formConfig?.graduating_term_rules || {}),
 },
 grading_and_gpa: {
 ...DEFAULT_BACHELOR_REGULATION_1403.grading_and_gpa,
 ...(formConfig?.grading_and_gpa || {}),
 },
 };

 const probationThreshold = cfg.probation_and_tenure?.probation_gpa_threshold ?? 12;
 const isProbated = simPrevGpa < probationThreshold;
 const isHonors = simPrevGpa >= (cfg.regular_term_rules?.honors_min_gpa ?? 17);

 // تشخیص ترم آخر
 const isGraduating = simIsSummer
 ? rem <= (cfg.summer_term_rules?.graduating_max_units ?? 8)
 : rem <= (cfg.graduating_term_rules?.max_units ?? 24);

 let allowedMax = cfg.regular_term_rules?.max_units ?? 20;
 let minAllowed = cfg.regular_term_rules?.min_units ?? 12;

 if (simIsSummer) {
 minAllowed = 0;
 allowedMax = cfg.summer_term_rules?.default_max_units ?? 6;
 if (isGraduating) allowedMax = cfg.summer_term_rules?.graduating_max_units ?? 8;

 if (
 simQuota === 'SHAHED_ISARGAR' &&
 cfg.quota_overrides?.SHAHED_ISARGAR?.summer_term_rules?.default_max_units
 ) {
 allowedMax = Math.max(
 allowedMax,
 cfg.quota_overrides.SHAHED_ISARGAR.summer_term_rules.default_max_units
 );
 }
 } else {
 if (isGraduating && cfg.graduating_term_rules?.can_take_with_probation) {
 allowedMax = cfg.graduating_term_rules?.max_units ?? 24;
 minAllowed = 0;
 } else if (isProbated) {
 allowedMax = cfg.regular_term_rules?.probation_max_units ?? 14;
 } else if (isHonors) {
 allowedMax = cfg.regular_term_rules?.honors_max_units ?? 24;
 }
 }

 // بررسی سد مشروطی یا سنوات
 const maxProbations = cfg.probation_and_tenure?.max_total_probations ?? 3;
 const maxSemesters = cfg.probation_and_tenure?.max_study_semesters ?? 10;
 const isBlockedProbation = simProbationCount >= maxProbations;
 const isBlockedTenure = simSemesters >= maxSemesters;
 const isBlocked = isBlockedProbation || isBlockedTenure;

 return {
 rem,
 isProbated,
 isHonors,
 isGraduating,
 allowedMax,
 minAllowed,
 isBlocked,
 isBlockedProbation,
 isBlockedTenure,
 policy: cfg.grading_and_gpa?.failed_course_gpa_policy ?? 'EXCLUDE_IF_PASSED',
 };
 }, [
 simTotalUnits,
 simPassedUnits,
 formConfig,
 simPrevGpa,
 simIsSummer,
 simQuota,
 simProbationCount,
 simSemesters,
 ]);

 return (
 <div className="card !p-5 rounded-2xl shadow-sm border border-slate-200 bg-white space-y-4">
 <div className="flex items-center justify-between">
 <div>
 <h2 className="font-black text-sm text-slate-900 flex items-center gap-2">
 <span><span aria-hidden="true">🧪</span></span>
 <span>شبیه‌ساز و تست زنده موتور آیین‌نامه‌ها (Sandbox)</span>
 </h2>
 <p className="text-xs text-slate-500 mt-0.5">
 با تغییر مقادیر زیر، تصمیمات موتور هوشمند آیین‌نامه‌ها را برای سناریو‌های مختلف
 تست و اعتبارسنجی نمایید.
 </p>
 </div>
 <span className="text-xs bg-slate-100 text-slate-600 px-3 py-1 rounded-xl border border-slate-200 font-mono">
 Live Regulation Evaluator
 </span>
 </div>

 {/* Simulation Inputs */}
 <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
 <div>
 <label className="block font-bold text-slate-700 mb-1">واحد‌های گذرانده:</label>
 <input
 type="number"
 value={simPassedUnits}
 onChange={e => setSimPassedUnits(Number(e.target.value))}
 className="w-full p-2 rounded-lg bg-white border border-slate-300 text-slate-900 font-mono"
 />
 </div>
 <div>
 <label className="block font-bold text-indigo-200 mb-1">کل واحد‌های چارت:</label>
 <input
 type="number"
 value={simTotalUnits}
 onChange={e => setSimTotalUnits(Number(e.target.value))}
 className="w-full p-2 rounded-lg bg-white border border-slate-300 text-slate-900 font-mono"
 />
 </div>
 <div>
 <label className="block font-bold text-slate-700 mb-1">معدل ترم قبل:</label>
 <input
 type="number"
 step="0.1"
 value={simPrevGpa}
 onChange={e => setSimPrevGpa(Number(e.target.value))}
 className="w-full p-2 rounded-lg bg-white border border-slate-300 text-slate-900 font-mono"
 />
 </div>
 <div>
 <label className="block font-bold text-slate-700 mb-1">تعداد مشروطی‌ها:</label>
 <input
 type="number"
 value={simProbationCount}
 onChange={e => setSimProbationCount(Number(e.target.value))}
 className="w-full p-2 rounded-lg bg-white border border-slate-300 text-slate-900 font-mono"
 />
 </div>
 <div>
 <label className="block font-bold text-slate-700 mb-1">نیمسال تحصیلی:</label>
 <input
 type="number"
 value={simSemesters}
 onChange={e => setSimSemesters(Number(e.target.value))}
 className="w-full p-2 rounded-lg bg-white border border-slate-300 text-slate-900 font-mono"
 />
 </div>
 <div>
 <label className="block font-bold text-slate-700 mb-1">نوع نیمسال جاری:</label>
 <select
 value={simIsSummer ? '1' : '0'}
 onChange={e => setSimIsSummer(e.target.value === '1')}
 className="w-full p-2 rounded-lg bg-white border border-slate-300 text-slate-900 font-medium"
 >
 <option value="0">نیمسال عادی (مهر / بهمن)</option>
 <option value="1">نیمسال تابستان</option>
 </select>
 </div>
 <div>
 <label className="block font-bold text-slate-700 mb-1">نوع سهمیه دانشجو:</label>
 <select
 value={simQuota}
 onChange={e => setSimQuota(e.target.value as any)}
 className="w-full p-2 rounded-lg bg-white border border-slate-300 text-slate-900 font-medium"
 >
 <option value="NORMAL">عادی</option>
 <option value="SHAHED_ISARGAR">شاهد و ایثارگر</option>
 <option value="ELITE">استعداد درخشان</option>
 </select>
 </div>
 </div>

 {/* Simulation Output Cards */}
 <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
 {/* Result Card 1 */}
 <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
 <span className="text-2xs text-slate-500 font-bold">
 سقف مجاز انتخاب واحد:
 </span>
 <div className="text-2xl font-black text-emerald-700">
 {faNum(simResults.allowedMax)} واحد
 </div>
 <p className="text-2xs text-slate-500">
 کف واحد مجاز: {faNum(simResults.minAllowed)} واحد
 </p>
 </div>

 {/* Result Card 2 */}
 <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
 <span className="text-2xs text-slate-500 font-bold">وضعیت فارغ‌التحصیلی:</span>
 <div className="text-sm font-extrabold text-amber-700">
 {simResults.isGraduating ? <><span aria-hidden="true">{"🎓"}</span>{" دانشجوی ترم آخر"}</> : 'تحصیل عادی'}
 </div>
 <p className="text-2xs text-slate-500">
 {faNum(simResults.rem)} واحد تا فراغت از تحصیل
 </p>
 </div>

 {/* Result Card 3 */}
 <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
 <span className="text-2xs text-slate-500 font-bold">وضعیت حساب دانشجو:</span>
 <div
 className={`text-sm font-extrabold ${
 simResults.isBlocked ? 'text-rose-700' : 'text-emerald-700'
 }`}
 >
 {simResults.isBlocked ? <><span aria-hidden="true">{"⛔"}</span>{" مسدود (کمیسیون سجاد)"}</> : <><span aria-hidden="true">{"✅"}</span>{" فعال و مجاز"}</>}
 </div>
 <p className="text-2xs text-slate-500">
 {simResults.isBlockedProbation
 ? 'تجاوز از سقف مشروطی'
 : simResults.isBlockedTenure
 ? 'اتمام سقف سنوات'
 : 'سیاست کارنامه: ' +
 (simResults.policy === 'EXCLUDE_IF_PASSED' ? 'حذف نمره ردی' : 'ابقای نمره')}
 </p>
 </div>
 </div>
 </div>
 );
}
