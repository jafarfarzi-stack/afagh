'use client';

import { faNum, type ClassSessionItem, type MakeupSessionRecord } from './roster';

const MAKEUP_TIME_OPTIONS = ['۰۸:۰۰ الی ۱۰:۰۰', '۱۰:۰۰ الی ۱۲:۰۰', '۱۲:۳۰ الی ۱۴:۰۰', '۱۳:۳۰ الی ۱۵:۳۰', '۱۵:۳۰ الی ۱۷:۳۰', '۱۷:۳۰ الی ۱۹:۳۰'];

export type MakeupForm = {
  replacedSessionNo: number; sessionDate: string; sessionTime: string; topic: string; reason: string;
};

/** وضعیت و تاریخچهٔ جلسات جبرانی + مودال ایجاد جلسه جبرانی و انتخاب کلاس. */
export default function MakeupSessionsPanel({
  makeupHistory, sessions, todayJalali, rooms,
  showMakeupModal, onCloseMakeup,
  makeupForm, onChangeMakeup,
  selectedRoomOptionId, onChangeSelectedRoomOptionId,
  onCreateMakeup,
}: {
  makeupHistory: MakeupSessionRecord[];
  sessions: ClassSessionItem[];
  todayJalali: string;
  rooms: { id: number; name: string; capacity: number; type: string }[];
  showMakeupModal: boolean;
  onCloseMakeup: () => void;
  makeupForm: MakeupForm;
  onChangeMakeup: (next: MakeupForm) => void;
  selectedRoomOptionId: number;
  onChangeSelectedRoomOptionId: (id: number) => void;
  onCreateMakeup: () => void;
}) {
  return (
    <>
      {/* Make-up Sessions Status Tracker for Professor */}
      <div className="order-7 bg-white rounded-2xl p-5 shadow-sm border border-slate-200 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div>
            <h3 className="font-extrabold text-slate-900 text-base">
              <span aria-hidden="true">📑</span> وضعیت و تاریخچه جلسات جبرانی ثبت‌شده
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              جلساتی که مستقیماً در کلاس خالی ثبت شده یا جهت تعیین سالن ویژه به آموزش ارجاع داده شده‌اند.
            </p>
          </div>
        </div>

        {makeupHistory.length === 0 ? (
          <div className="text-center p-6 bg-slate-50 rounded-2xl text-xs font-bold text-slate-500">
            هیچ جلسه جبرانی برای این درس ثبت نشده است.
          </div>
        ) : (
          <div className="space-y-3">
            {makeupHistory.map(req => (
              <div key={req.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-2">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-2 border-b border-slate-200">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-slate-900 text-sm">{req.courseTitle} (گروه {faNum(req.groupNumber)})</span>
                    <span className="text-xs text-slate-600 font-bold">مدرس: {req.professorName}</span>
                    <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-900 font-bold text-3xs">
                      جبران جلسه {faNum(req.replacedSessionNo)}
                    </span>
                  </div>

                  <div>
                    {req.status === 'REJECTED' ? (
                      <span className="px-3 py-1 rounded-full bg-rose-100 text-rose-900 font-black text-xs border border-rose-300">
                        ✕ رد شده توسط آموزش
                      </span>
                    ) : req.status === 'APPROVED_DIRECT' || req.status === 'APPROVED_BY_EDUCATION' ? (
                      <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 font-black text-xs border border-emerald-300">
                        ✓ تایید و ابلاغ شد (مکان: {req.roomName})
                      </span>
                    ) : (
                      <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-900 font-black text-xs border border-amber-300 animate-pulse">
                        <span aria-hidden="true">⏳</span> در انتظار تخصیص کلاس توسط آموزش
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <div>
                    <span className="text-slate-500 block">زمان برگزاری:</span>
                    <span className="font-bold text-slate-900">{req.sessionDate} — ساعت {req.sessionTime}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">محل تشکیل:</span>
                    <span className="font-extrabold text-indigo-950"><span aria-hidden="true">🏛️</span> {req.roomName}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">سرفصل تدریس:</span>
                    <span className="font-bold text-slate-700">{req.topic}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* MODAL: Professor Creates Make-up Session & Selects Free Classrooms Directly */}
      {showMakeupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 space-y-4 animate-scaleUp text-slate-900">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <h3 className="font-extrabold text-base text-slate-900">
                <span aria-hidden="true">➕</span> ایجاد و تخصیص کلاس جلسه جبرانی
              </h3>
              <button onClick={onCloseMakeup} className="text-slate-400 hover:text-slate-700" aria-label="بستن"><span aria-hidden="true">✕</span></button>
            </div>

            <p className="text-xs text-slate-600 leading-5">
              استاد گرامی، در این فرم می‌توانید از میان <b>کلاس‌های خالی و در دسترس دانشگاه در تاریخ و ساعت انتخابی</b>، مستقیماً کلاس مورد نظر را انتخاب و نهایی فرمایید. در صورت عدم وجود کلاس مناسب، درخواست جهت تخصیص سالن ویژه به آموزش ارسال خواهد شد.
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">جلسه غیبت مورد نظر جهت جبران:</label>
                <select
                  value={makeupForm.replacedSessionNo}
                  onChange={e => onChangeMakeup({ ...makeupForm, replacedSessionNo: Number(e.target.value) })}
                  className="w-full border border-slate-300 rounded-xl p-2.5 font-bold"
                >
                  {sessions.filter(s => s.professorStatus === 'ABSENT' || s.isHeld).map(s => (
                    <option key={s.sessionNo} value={s.sessionNo}>
                      جلسه {faNum(s.sessionNo)} (مورخ {s.sessionDate}) {s.professorStatus === 'ABSENT' ? '🔴 غیبت استاد' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    تاریخ برگزاری (باید بعد از {todayJalali} باشد):
                  </label>
                  <input
                    type="text"
                    value={makeupForm.sessionDate}
                    onChange={e => onChangeMakeup({ ...makeupForm, sessionDate: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-bold font-mono"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">ساعت تشکیل:</label>
                  <select
                    value={makeupForm.sessionTime}
                    onChange={e => onChangeMakeup({ ...makeupForm, sessionTime: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl p-2.5 font-bold"
                  >
                    <option value="">انتخاب بازهٔ ساعتی…</option>
                    {MAKEUP_TIME_OPTIONS.map(t => (
                      <option key={t} value={t}>{t.replace('الی', 'الی')}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Free Classrooms Selector */}
              <div>
                <label className="font-extrabold text-slate-900 block mb-1">
                  <span aria-hidden="true">🏛️</span> انتخاب کلاس (لیست واقعی کلاس‌های دانشگاه — هماهنگی نهایی با آموزش):
                </label>
                <select
                  value={selectedRoomOptionId}
                  onChange={e => onChangeSelectedRoomOptionId(Number(e.target.value))}
                  className="w-full border-2 border-indigo-500 rounded-xl p-2.5 font-extrabold bg-indigo-50/50 text-indigo-950"
                >
                  {rooms.length === 0 && (
                    <option value={0}>🏢 بدون کلاس — درخواست تخصیص از ادارهٔ آموزش</option>
                  )}
                  {rooms.map(room => (
                    <option key={room.id} value={room.id}>
                      🏫 {room.name} (ظرفیت {faNum(room.capacity)} نفر)
                    </option>
                  ))}
                  {rooms.length > 0 && (
                    <option value={0}>🏢 سایر / درخواست تخصیص از ادارهٔ آموزش</option>
                  )}
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">سرفصل و مبحث تدریس جلسه جبرانی:</label>
                <input
                  type="text"
                  value={makeupForm.topic}
                  onChange={e => onChangeMakeup({ ...makeupForm, topic: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl p-2.5 font-bold"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">دلیل برگزاری جلسه جبرانی:</label>
                <input
                  type="text"
                  value={makeupForm.reason}
                  onChange={e => onChangeMakeup({ ...makeupForm, reason: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl p-2.5 font-bold"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-200">
              <button
                onClick={onCreateMakeup}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-emerald-700 to-emerald-800 hover:from-emerald-800 text-white font-extrabold text-xs transition shadow-md"
              >
                {selectedRoomOptionId !== 0 ? '✓ ثبت و تخصیص مستقیم کلاس جبرانی' : <><span aria-hidden="true">{"🚀"}</span>{" ارسال به آموزش جهت تخصیص سالن"}</>}
              </button>
              <button
                onClick={onCloseMakeup}
                className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition"
              >
                انصراف
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
