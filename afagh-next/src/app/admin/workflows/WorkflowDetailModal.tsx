'use client';

import Modal from '@/components/ui/Modal';
import { formatJalaliDateTime } from '@/lib/calendar';
import { formDataLabel, formDataValueLabel, stepActionLabel } from '@/lib/workflow-labels';
import { roleLabel, statusBadge, statusFa, type ProcessItem, type RequestInboxItem } from './workflows-model';

/** دیالوگ جزئیات پرونده: فرم درخواست، لاگ گام‌ها و تسویه‌های موازی. */
export default function WorkflowDetailModal({ detailReq, processesList, onClose, onShowCert }: {
  detailReq: RequestInboxItem;
  processesList: ProcessItem[];
  onClose: () => void;
  onShowCert: (req: RequestInboxItem) => void;
}) {
  return (
 <Modal
 open
 onClose={() => onClose()}
 title={`جزئیات پرونده ${detailReq.trackingCode}`}
 size="lg"
 footer={(
 <div className="ms-auto">
 <button onClick={() => onClose()} className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100">بستن</button>
 </div>
 )}
 >
 <div className="space-y-4 text-xs">
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3">
 <div><span className="text-slate-500">دانشجو:</span> <b>{detailReq.studentName}</b> <span className="font-mono text-slate-400" dir="ltr">{detailReq.studentCode}</span></div>
 <div><span className="text-slate-500">فرآیند:</span> <b>{detailReq.processTitle}</b></div>
 <div><span className="text-slate-500">وضعیت:</span> <span className={`px-2 py-0.5 rounded-full text-2xs font-bold border ${statusBadge[detailReq.status] || 'bg-slate-100'}`}>{statusFa[detailReq.status] ?? detailReq.status}</span></div>
 <div><span className="text-slate-500">گام فعلی:</span> <b>{detailReq.currentStepTitle || '—'}</b></div>
 </div>

 <div>
 <h3 className="mb-2 font-black text-slate-800">فرم/اطلاعات درخواست</h3>
 {detailReq.formData && Object.keys(detailReq.formData).length > 0 ? (
 <div className="rounded-xl border border-slate-200 overflow-x-auto">
 <table className="w-full min-w-[320px] text-right">
 <caption className="sr-only">فیلدهای فرم درخواست</caption>
 <tbody>
 {Object.entries(detailReq.formData).map(([k, v]) => {
 const schema = processesList.find(p => p.code === detailReq.processCode)?.formSchema ?? null;
 return (
 <tr key={k} className="border-b border-slate-100 last:border-0">
 <th scope="row" className="p-2 font-bold text-slate-600 bg-slate-50 w-40">{formDataLabel(schema, k)}</th>
 <td className="p-2 text-slate-800 whitespace-pre-wrap break-words">{formDataValueLabel(schema, k, v)}</td>
 </tr>
 );
 })}
 </tbody>
 </table>
 </div>
 ) : <p className="text-slate-400">اطلاعات فرمی ثبت نشده است.</p>}
 </div>

 <div>
 <h3 className="mb-2 font-black text-slate-800">گام‌ها و یادداشت‌ها</h3>
 {detailReq.logs.length > 0 ? (
 <div className="space-y-2">
 {detailReq.logs.map((l) => (
 <div key={l.id} className="rounded-xl border border-slate-200 p-2.5">
 <div className="flex flex-wrap items-center gap-2">
 <b className="text-slate-800">{l.stepTitle}</b>
 <span className="text-2xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{roleLabel(l.actorRole)}</span>
 <span className="text-2xs px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">{l.action ? stepActionLabel(l.action) : '—'}</span>
 </div>
 {l.notes && <p className="mt-1 text-slate-600 whitespace-pre-wrap">{l.notes}</p>}
 <p className="mt-1 text-3xs text-slate-400">
 {l.assignedAt ? `واگذاری: ${formatJalaliDateTime(l.assignedAt)}` : ''}
 {l.completedAt ? ` · تکمیل: ${formatJalaliDateTime(l.completedAt)}` : ''}
 </p>
 </div>
 ))}
 </div>
 ) : <p className="text-slate-400">لاگی ثبت نشده است.</p>}
 </div>

 {detailReq.checkpoints.length > 0 && (
 <div>
 <h3 className="mb-2 font-black text-slate-800">تسویه‌های موازی</h3>
 <div className="flex flex-wrap gap-2">
 {detailReq.checkpoints.map((cp) => (
 <span key={cp.id} className={`px-2 py-1 rounded-lg text-2xs font-bold border ${cp.isCleared ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>
 {cp.departmentTitle} — {cp.isCleared ? 'تسویه شده' : 'در انتظار'}{cp.notes ? ` (${cp.notes})` : ''}
 </span>
 ))}
 </div>
 </div>
 )}

 <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
 <span className="text-slate-500">نتیجه/وضعیت نهایی: </span>
 <b>{statusFa[detailReq.status] ?? detailReq.status}</b>
 {detailReq.satisfactionScore != null && <span className="ms-2 text-slate-500">امتیاز رضایت: <b>{detailReq.satisfactionScore}</b></span>}
 {detailReq.processCode === 'ENROLLMENT_CERT' && (
 <div className="mt-2 flex flex-wrap items-center gap-2">
 <span className="text-slate-500">شماره گواهی:</span>
 <b className="font-mono" dir="ltr">{detailReq.certificateNumber || detailReq.trackingCode}</b>
 <button type="button" onClick={() => onShowCert(detailReq)} className="rounded-lg bg-emerald-700 px-3 py-1 text-2xs font-bold text-white hover:bg-emerald-800">مشاهده/چاپ گواهی</button>
 </div>
 )}
 </div>
 </div>
 </Modal>
  );
}
