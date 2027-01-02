'use client';

import SubHeader from '@/components/SubHeader';
import { roleLabel, type AnalyticsData } from './workflows-model';

/** تب ۳: تحلیل گلوگاه‌ها، مقایسه دانشکده‌ها و ارزیابی عملکرد پرسنل. */
export default function WorkflowAnalyticsTab({ analytics }: { analytics: AnalyticsData }) {
  return (
 <div className="space-y-6">
 {/* ۰. داشبورد زنده عملیاتی و پرونده‌های فوری (Real-time Operations Dashboard) */}
   {analytics.urgentCases && analytics.urgentCases.length > 0 && (
    <div className="space-y-4">
     <SubHeader
      printHidden={false}
      title={<><span aria-hidden="true">🚨</span> پایش زنده پرونده‌های بحرانی و در مسیر انقضا</>}
      controls={(
       <span className="inline-flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" aria-hidden="true" />
        <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-200">
         {analytics.urgentCases.length} پرونده فوری
        </span>
       </span>
      )}
     />

     <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {analytics.urgentCases.map(uc => (
       <div
        key={uc.requestId}
        className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 dark:bg-slate-800 dark:border-slate-700 flex items-center justify-between text-xs"
       >
        <div className="space-y-1">
         <div className="flex items-center gap-2">
          <span className="font-mono font-black text-amber-700 dark:text-amber-400" dir="ltr">{uc.trackingCode}</span>
          <span className="font-bold text-slate-900 dark:text-slate-100">{uc.studentName}</span>
         </div>
         <p className="text-2xs text-slate-500 dark:text-slate-400">
          {uc.processTitle} · {uc.currentStepTitle} ({roleLabel(uc.roleCode, 'کارشناس')})
         </p>
        </div>

        <div className="text-left space-y-1">
         <span
          className={`px-2 py-0.5 rounded text-3xs font-bold block ${
           uc.isBreached
            ? 'bg-red-500 text-white'
            : 'bg-amber-400 text-slate-950'
          }`}
         >
          {uc.isBreached ? <><span aria-hidden="true">{"⚠️"}</span>{" نقض مهلت"}</> : `⏳ ${uc.hoursRemaining} ساعت باقی‌مانده`}
         </span>
         <span className="text-3xs text-slate-500 dark:text-slate-400 font-mono">
          سپری‌شده: {uc.hoursElapsed}h / {uc.slaHours}h
         </span>
        </div>
       </div>
      ))}
     </div>
    </div>
   )}

 {/* ۰.۱. گزارش مقایسه‌ای دانشکده‌ها (Comparative Faculty Benchmarking) */}
 {analytics.facultyReports && analytics.facultyReports.length > 0 && (
 <div className="card p-5 bg-white border border-slate-200 rounded-2xl shadow-sm space-y-4">
 <div className="border-b pb-3 flex items-center justify-between">
 <div>
 <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
 <span><span aria-hidden="true">🏛️</span> گزارش مقایسه‌ای عملکرد دانشکده‌ها</span>
 </h2>
 <p className="text-xs text-slate-500 mt-0.5">
 مقایسه سرعت پاسخگویی، پایبندی به مهلت و رضایت دانشجویی بین دانشکده‌های دانشگاه آفاق
 </p>
 </div>
 <span className="text-xs font-bold px-3 py-1 rounded-xl bg-indigo-50 text-indigo-900 border">
 دوره ارزیابی: نیمسال جاری
 </span>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
 {analytics.facultyReports.map(fac => (
 <div
 key={fac.facultyId}
 className="p-4 rounded-2xl border-2 border-slate-200 bg-slate-50/70 space-y-3 hover:border-indigo-300 transition"
 >
 <div className="flex items-center justify-between">
 <h3 className="font-black text-xs text-slate-900">{fac.facultyName}</h3>
 <span className="w-8 h-8 rounded-xl bg-indigo-600 text-white font-black text-xs flex items-center justify-center">
 {fac.efficiencyGrade}
 </span>
 </div>

 <div className="space-y-1.5 text-xs pt-2 border-t border-slate-200 text-slate-600">
 <div className="flex justify-between">
 <span>حجم پرونده‌های مختومه:</span>
 <b className="font-mono text-slate-900">{fac.totalRequests} پرونده</b>
 </div>
 <div className="flex justify-between">
 <span>سرعت اقدام:</span>
 <b className="font-mono text-indigo-950">{fac.avgMttrHours} ساعت</b>
 </div>
 <div className="flex justify-between">
 <span>پایبندی به مهلت:</span>
 <b className="font-mono text-emerald-800 font-black">{fac.slaCompliancePercent}٪</b>
 </div>
 <div className="flex justify-between">
 <span>رضایت دانشجو:</span>
 <b className="font-mono text-amber-600 font-black">★ {fac.csatScore}</b>
 </div>
 </div>
 </div>
 ))}
 </div>
 </div>
 )}

 {/* ۱. نقشه حرارتی مراحل (Process Step Heatmap) */}
 <div className="card p-5 bg-white border border-slate-200 rounded-2xl shadow-sm space-y-4">
 <div>
 <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
 <span><span aria-hidden="true">🔥</span> نقشه حرارتی مراحل و شناسایی گلوگاه‌ها (Process Step Heatmap)</span>
 </h2>
 <p className="text-xs text-slate-500 mt-0.5">
 مقایسه میانگین زمان توقف واقعی در هر گام اداری در مقایسه با استاندارد مجاز
 </p>
 </div>

 <div className="overflow-x-auto">
 <table className="w-full text-right text-xs rt rt--scroll">
 <caption className="sr-only">نقشهٔ حرارتی مراحل فرآیند</caption>
 <thead>
 <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-extrabold">
 <th scope="col" className="p-2.5">فرآیند</th>
 <th scope="col" className="p-2.5">گام اجرایی</th>
 <th scope="col" className="p-2.5">نقش متولی</th>
 <th scope="col" className="p-2.5">مهلت هدف</th>
 <th scope="col" className="p-2.5">میانگین زمان واقعی</th>
 <th scope="col" className="p-2.5">تعداد در صف</th>
 <th scope="col" className="p-2.5">وضعیت گلوگاه</th>
 </tr>
 </thead>
 <tbody>
 {analytics.heatmap.map((item, idx) => (
 <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50">
 <th scope="row" className="p-2.5 font-bold text-slate-800 text-right">{item.processTitle}</th>
 <td className="p-2.5">{item.stepTitle}</td>
 <td className="p-2.5 font-medium">{roleLabel(item.roleCode)}</td>
 <td className="p-2.5 font-mono">{item.targetSlaHours} ساعت</td>
 <td className="p-2.5 font-mono font-bold text-indigo-950">{item.avgDurationHours} ساعت</td>
 <td className="p-2.5 font-mono font-bold text-amber-700">{item.pendingCount} پرونده</td>
 <td className="p-2.5">
 <span
 className={`px-2.5 py-0.5 rounded-full text-3xs font-bold ${
 item.statusLevel === 'BOTTLENECK'
 ? 'bg-red-500 text-white shadow-sm'
 : item.statusLevel === 'WARNING'
 ? 'bg-amber-400 text-slate-950 font-bold'
 : 'bg-emerald-100 text-emerald-900'
 }`}
 >
 {item.statusLevel === 'BOTTLENECK' ? <><span aria-hidden="true">{"🚨"}</span>{" گلوگاه حاد"}</> : item.statusLevel === 'WARNING' ? <><span aria-hidden="true">{"⚠️"}</span>{" هشدار تاخیر"}</> : '✓ روان و بهینه'}
 </span>
 </td>
 </tr>
 ))}
 </tbody>
 </table>
 </div>
 </div>

 {/* ۲. وضعیت صف‌های اداری (Queue Depth Monitor) */}
 <div className="card p-5 bg-white border border-slate-200 rounded-2xl shadow-sm space-y-4">
 <div>
 <h2 className="text-sm font-black text-slate-900">
 
 <span aria-hidden="true">📊</span> پایش طول صف کارتابل ادارات و دوایر دانشگاه (Queue Length Monitor)
 </h2>
 <p className="text-xs text-slate-500 mt-0.5">
 تعداد درخواست‌های انباشته‌شده و مدت زمان معطلی قدیمی‌ترین پرونده در هر بخش
 </p>
 </div>

 <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
 {analytics.departmentQueues.map((dept, i) => (
 <div key={i} className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-2">
 <div className="flex items-center justify-between">
 <span className="font-extrabold text-xs text-slate-900">{dept.roleTitleFa}</span>
 <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-white border text-indigo-900">
 {dept.pendingCount} پرونده
 </span>
 </div>
 <div className="space-y-1 text-2xs text-slate-500 pt-2 border-t border-slate-200">
 <p>میانگین زمان رسیدگی: <b className="text-slate-800 font-mono">{dept.avgWaitHours} ساعت</b></p>
 <p>قدیمی‌ترین پرونده معلق: <b className="text-amber-800 font-mono">{dept.oldestPendingHours} ساعت پیش</b></p>
 </div>
 </div>
 ))}
 </div>
 </div>

 {/* ۳. ماتریس ارزیابی عملکرد پرسنل (Staff KPI Matrix) */}
 <div className="card p-5 bg-white border border-slate-200 rounded-2xl shadow-sm space-y-4">
 <div>
 <h2 className="text-sm font-black text-slate-900">
 
 <span aria-hidden="true">🏆</span> ماتریس ارزیابی شاخص‌های عملکرد کلیدی کارکنان و اساتید (Staff KPI Matrix)
 </h2>
 <p className="text-xs text-slate-500 mt-0.5">
 سنجش سرعت اقدام، نرخ پایبندی به مهلت‌ها، حجم خروجی، نرخ ارجاع خودکار و رضایت دانشجویان
 </p>
 </div>

 <div className="overflow-x-auto">
 <table className="w-full text-right text-xs rt rt--scroll">
 <caption className="sr-only">ماتریس ارزیابی عملکرد پرسنل</caption>
 <thead>
 <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-extrabold">
 <th scope="col" className="p-3">نام و مسئولیت</th>
 <th scope="col" className="p-3 text-center">حجم خروجی (Throughput)</th>
 <th scope="col" className="p-3 text-center">سرعت اقدام</th>
 <th scope="col" className="p-3 text-center">پایبندی به مهلت</th>
 <th scope="col" className="p-3 text-center">ارجاع خودکار</th>
 <th scope="col" className="p-3 text-center">رضایت دانشجو</th>
 <th scope="col" className="p-3 text-center">امتیاز بهره‌وری</th>
 </tr>
 </thead>
 <tbody>
 {analytics.staffKpiList.map((st, idx) => (
 <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50">
 <th scope="row" className="p-3">
 <p className="font-extrabold text-slate-900">{st.fullName}</p>
 <span className="text-3xs text-slate-400">{roleLabel(st.actorRole)}</span>
 </th>
 <td className="p-3 text-center font-mono font-bold text-indigo-950">
 {st.totalResolved} پرونده
 </td>
 <td className="p-3 text-center font-mono text-slate-700">
 {st.avgMttrHours} ساعت
 </td>
 <td className="p-3 text-center">
 <span className="font-mono font-extrabold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
 {st.slaAdherencePercent}%
 </span>
 </td>
 <td className="p-3 text-center font-mono text-red-700 font-bold">
 {st.escalationCount} بار
 </td>
 <td className="p-3 text-center font-mono text-amber-500 font-bold">
 ★ {st.avgCsatScore}
 </td>
 <td className="p-3 text-center">
 <div className="w-20 mx-auto bg-slate-200 rounded-full h-2.5 overflow-hidden">
 <div
 className="bg-indigo-600 h-2.5 rounded-full"
 style={{ width: `${st.productivityScore}%` }}
 />
 </div>
 <span className="text-3xs font-mono text-slate-500 mt-0.5 block">{st.productivityScore} / ۱۰۰</span>
 </td>
 </tr>
 ))}
 </tbody>
 </table>
 </div>
 </div>
 </div>
  );
}
