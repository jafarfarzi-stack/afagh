// ════════════════════════════════════════════════════════════════════════
//  رجیستری کارت‌های مرکز گزارش‌ها — دسته‌ها، زیرگروه‌ها، توضیح‌ها و فهرست کارت‌ها
//  (اقدام ۴ موج ۲ — فاز ۳: استخراج از ReportsClient؛ بدون هیچ import)
//  در ReportsClient وارد می‌شود؛ تست‌های گارد رجیستری هر دو فایل را می‌خوانند.
// ════════════════════════════════════════════════════════════════════════

export type ReportCat = 'students' | 'probation' | 'program' | 'exams' | 'classes' | 'finance' | 'finance-tuition' | 'finance-teaching' | 'finance-ops' | 'graduates' | 'council' | 'research';

export type Card = { kind: string; icon: string; title: string; cat: ReportCat; needsTerm?: boolean; soon?: boolean; desc?: string; customs?: { key: string; title: string }[] };

export const CATEGORIES: { key: ReportCat; label: string }[] = [
  { key: 'students', label: '🧑‍🎓 دانشجویی و فهرست' },
  { key: 'probation', label: '⚠️ مشروطی و آیین‌نامه' },
  { key: 'program', label: '🗓️ برنامه و نمره' },
  { key: 'exams', label: '📝 امتحانات' },
  { key: 'classes', label: '🏫 کلاس‌ها و استادان' },
  { key: 'graduates', label: '🎓 دانش‌آموختگان و مدارک' },
  { key: 'council', label: '🏛️ شورا و مکاتبات' },
  { key: 'research', label: '🔬 پژوهش و آزمون جامع' },
  { key: 'finance', label: '💰 پرداخت و حسابداری' },
  { key: 'finance-tuition', label: '🎓 شهریهٔ دانشجو' },
  { key: 'finance-teaching', label: '👨‍🏫 حق‌التدریس و شاخص‌های اساتید' },
  { key: 'finance-ops', label: '📦 انبار، قرارداد‌ها و پیمانکاران' },
];

/** تب «همه» — کل فهرست یک‌جا، تا کاربر ناآشنا به دسته‌بندی گم نشود */
export const ALL_TAB = '__all';

/**
 * زیرگروهِ هر گزارش داخل تب خودش — یک تب ۱۳ کارتی به چند بخش قابل اسکن
 * تبدیل می‌شود (ایراد «دکمه‌ها در هم‌برهم‌اند و دسته‌بندی ندارند»).
 * کلیدِ ناموجود = «سایر».
 */
export const SUB: Record<string, string> = {
  'active-term': 'فهرست و وضعیت', 'status-summary': 'فهرست و وضعیت', 'status-report': 'فهرست و وضعیت',
  'by-faculty': 'فهرست و وضعیت', 'by-major': 'فهرست و وضعیت', 'grade-status': 'وضعیت نمره',
  entries: 'فهرست و وضعیت', incomplete: 'پروندهٔ ناقص', docs: 'پروندهٔ ناقص',
  'no-photo': 'پروندهٔ ناقص', noshow: 'تغییرات', transfers: 'تغییرات',
  'major-change-report': 'تغییرات', 'status-change-report': 'تغییرات',
  top: 'برترین‌ها', 'top-students': 'برترین‌ها',
  probation: 'مشروطی', 'probation-violations': 'مشروطی', 'probation-chains': 'مشروطی',
  'unit-cap-violations': 'سقف و کف واحد', 'repeated-courses': 'دروس', 'third-attempt': 'دروس',
  'prereq-violations': 'دروس', 'course-grade-status': 'دروس',
  'enrollment-pick': 'ثبت‌نام و درس', 'offered-course-roster': 'ثبت‌نام و درس',
  'student-weekly-conflicts': 'تداخل برنامه', 'student-exam-conflicts': 'تداخل برنامه',
  'gpa-refresh-preview': 'معدل و پرونده', 'profile-refresh': 'معدل و پرونده',
  'portal-export': 'معدل و پرونده', 'grade-audit-log': 'معدل و پرونده',
  'exam-session-sheet': 'جلسه و صندلی', 'seat-numbers': 'جلسه و صندلی',
  'final-exam-schedule': 'جلسه و صندلی', 'exam-entry-card': 'جلسه و صندلی',
  'grade-entry-report': 'ثبت نمره', 'grade-deadline': 'ثبت نمره', 'transcript-card': 'کارنامه',
  'empty-rooms': 'کلاس و سالن', 'weekly-timetable': 'کلاس و سالن', 'room-conflicts': 'کلاس و سالن',
  'low-enrollment': 'کلاس و سالن', 'makeup-courses': 'کلاس و سالن',
  'staff-list': 'استادان', 'staff-courses': 'استادان', 'staff-timetable': 'استادان',
  'prof-formation-summary': 'تشکیل جلسات', 'prof-formation-detail': 'تشکیل جلسات',
  'prof-formation-none': 'تشکیل جلسات', 'prof-sessions-unformed': 'تشکیل جلسات',
  'attendance-list': 'حضور و غیاب',
  'total-payments': 'پرداخت‌ها', 'student-payments': 'پرداخت‌ها', 'term-payments': 'پرداخت‌ها',
  'finance-worklist': 'پرداخت‌ها', tuition: 'شهریه',
  'accounting-voucher': 'حسابداری', 'general-ledger': 'حسابداری', 'daily-journal': 'حسابداری',
  'income-statement': 'صورت‌های مالی', 'balance-sheet': 'صورت‌های مالی', 'cash-flow': 'صورت‌های مالی',
  'costing-report': 'صورت‌های مالی', 'budget-variance': 'صورت‌های مالی', 'sales-report': 'صورت‌های مالی',
  'revenue-hierarchy': 'صورت‌های مالی', 'vat-report': 'حسابداری', 'company-expenses': 'هزینه‌ها',
  'gl-trial-balance': 'صورت‌های مالی', 'gl-balance-sheet': 'صورت‌های مالی', 'gl-income-statement': 'صورت‌های مالی',
  'allocation-report': 'هزینه‌ها',
  'contractor-report': 'قرارداد و انبار', 'contractor-settlement': 'قرارداد و انبار',
  'insurance-report': 'قرارداد و انبار', 'legal-report': 'قرارداد و انبار', 'inventory-report': 'قرارداد و انبار',
  'tuition-statement': 'شهریهٔ دانشجو', 'tuition-overview': 'شهریهٔ دانشجو',
  'tuition-faculty-detail': 'شهریهٔ دانشجو', 'semester-detail': 'شهریهٔ دانشجو',
  'semester-major-detail': 'شهریهٔ دانشجو', 'faculty-financial': 'شهریهٔ دانشجو',
  'semester-financial': 'شهریهٔ دانشجو', 'major-financial': 'شهریهٔ دانشجو', 'term-financial': 'شهریهٔ دانشجو',
  'tuition-tariff': 'تعرفه', 'payroll-overview': 'حق‌التدریس',
  'bi-teaching-quality': 'کیفیت و امکانات', 'bi-facilities': 'کیفیت و امکانات',
  proposals: 'پروپوزال و دفاع', 'proposal-cap': 'پروپوزال و دفاع', defenses: 'پروپوزال و دفاع',
  seminars: 'پروپوزال و دفاع', jame: 'آزمون جامع', payesh: 'پایش',
  'council-edu': 'شورا', discipline: 'شورا', 'letter-templates': 'مکاتبات', 'pending-requests': 'مکاتبات',
  graduates: 'دانش‌آموختگان', 'graduates-info': 'دانش‌آموختگان', 'grad-cert': 'گواهی‌ها',
  'study-cert': 'گواهی‌ها', 'edu-confirm': 'گواهی‌ها', 'military-defer': 'گواهی‌ها',
  'student-card': 'کارت و پرونده', 'graduation-dossiers': 'کارت و پرونده',
};

/** توضیح یک‌خطی فقط برای کارت‌هایی که عنوانشان به‌تنهایی گویا نیست */
export const DESC: Record<string, string> = {
  'status-summary': 'شمارش دانشجویان به تفکیک وضعیت و مقطع',
  'status-report': 'یک ردیف برای هر دانشجو با وضعیت فعلی',
  'status-change-report': 'گذارِ وضعیت از ترمی به ترم دیگر',
  'major-change-report': 'دانشجویان با کد وضعیتِ تغییر رشته',
  top: 'میانگین سادهٔ نمرات دروس (حداقل ۱۷ و ۱۰ درس)',
  'top-students': 'معدلِ رسمی و وزنی، با رتبه',
  probation: 'مشروطیِ همین ترم بر پایهٔ معدل رسمی',
  'probation-violations': 'تعداد ترم‌های مشروطی در برابر سقف آیین‌نامه',
  'probation-chains': 'طولانی‌ترین زنجیرهٔ مشروطیِ متوالی',
  incomplete: 'دانشجویان با کد ملی/موبایل/رشتهٔ ناقص',
  docs: 'وضعیت مدارک پروندهٔ دانشجویان فعال',
  'no-photo': 'برای پیگیری عکس دانشجو',
  'offered-course-roster': 'نیازمند کد یا نام درس — یک ردیف per ثبت‌نام',
  'enrollment-pick': 'تجمیعی per دانشجو در یک ترم',
  'exam-session-sheet': 'شمارش حاضر/غایب هر سانس',
  'seat-numbers': 'دانشجو × صندلی هر سانس',
  'final-exam-schedule': 'تاریخ و ساعت هر درس',
  'grade-entry-report': 'وضعیت ثبت نمرهٔ استادان',
  'grade-deadline': 'روز‌های باقی‌مانده تا مهلت ثبت',
  'staff-list': 'کد/مرتبه/گروه + تعداد ارائه (پیش‌فرض: فقط فعال)',
  'staff-courses': 'ارائه‌های هر استاد در ترم',
  'staff-timetable': 'جلسات هفتگی هر استاد',
  'prof-formation-summary': 'درصد تشکیل جلسات per استاد',
  'prof-formation-detail': 'همان آمار per استاد × درس',
  'prof-formation-none': 'استادانی که حضوری ثبت نکرده‌اند',
  'prof-sessions-unformed': 'ریز جلساتی که حضور استاد ثبت نشده',
  'attendance-list': 'حضور/غیاب دانشجویان هر ارائه',
  'total-payments': 'مانده + کل پرداختی هر دانشجو',
  'student-payments': 'ریز فیش‌های پرداخت',
  'term-payments': 'جمع پرداختی هر ترم',
  'finance-worklist': 'ماندهٔ مالی همهٔ دانشجویان',
  tuition: 'ریز تراکنش‌های شهریه',
  'tuition-statement': 'بدهی/تخفیف/پرداختی/مانده هر دانشجو',
  'tuition-overview': 'مانده + واحد و مساعده',
  'semester-major-detail': 'گزارش مالی نیمسال به تفکیک رشته و نیمسال ورود — فرم رسمی fqSumTa.',
  'faculty-financial': 'گزارش مالی تجمیعی به تفکیک دانشکده و ترم ورود — فرم رسمی fqTrDaTe.',
  'semester-financial': 'گزارش مالی نیمسال به تفکیک نیمسال ورود — فرم رسمی fqTr.',
  'major-financial': 'گزارش مالی تجمیعی به تفکیک مقطع و رشته.',
  'exam-entry-card': 'کارت ورود به جلسهٔ دانشجو',
  'transcript-card': 'کارنامهٔ تحصیلی',
  'graduation-dossiers': 'وضعیت پروندهٔ فراغت‌التحصیلی',
  payesh: 'پاسخ‌های طرح پایش',
  jame: 'واجدان شرایط آزمون جامع',
  'gl-trial-balance': 'جمع بدهکار/بستانکار هر حساب از اسناد ثبت‌شده',
  'gl-balance-sheet': 'دارایی = بدهی + حقوق صاحبان سهام + سود/زیان دوره',
  'gl-income-statement': 'درآمد‌ها، کاهنده‌ها و هزینه‌های دوره از دفتر کل',
};

export const CARDS: Card[] = [
  { kind: 'active-term', cat: 'students', icon: '🧑‍🎓', title: 'گزارش دانشجویان فعال ترم', needsTerm: true },
  { kind: 'status-summary', cat: 'students', icon: '📊', title: 'گزارش خلاصه وضعیت تحصیلی' },
  { kind: 'by-faculty', cat: 'students', icon: '🏛️', title: 'گزارش به تفکیک دانشکده' },
  { kind: 'by-major', cat: 'students', icon: '📚', title: 'گزارش دانشجویان هر رشته' },
  { kind: 'grade-status', cat: 'students', icon: '📝', title: 'دانشجویان برحسب وضعیت نمره', needsTerm: true },
  { kind: 'probation', cat: 'probation', icon: '⚠️', title: 'مشروطی‌های ترم', needsTerm: true },
  { kind: 'top', cat: 'program', icon: '🏆', title: 'گزارش نمرات برتر هر رشته' },
  { kind: 'incomplete', cat: 'students', icon: '📋', title: 'تکمیلی دانشجویان (پرونده ناقص)' },
  { kind: 'graduates', cat: 'graduates', icon: '🎓', title: 'دانش‌آموختگان', desc: 'فهرست پایه: کد، نام، کد ملی، رشته، مقطع، ورودی' },
  { kind: 'entries', cat: 'students', icon: '📥', title: 'ورودی‌های جدید' },
  { kind: 'noshow', cat: 'students', icon: '🚫', title: 'عدم مراجعه‌ها' },
  { kind: 'transfers', cat: 'students', icon: '🔀', title: 'میهمان / انتقالی' },
  { kind: 'tuition', cat: 'finance-tuition', icon: '💰', title: 'گزارش شهریه / تراکنش مالی', needsTerm: true },
  { kind: 'payesh', cat: 'research', icon: '🗂️', title: 'گزارش پاسخ‌های طرح پایش' },
  { kind: 'jame', cat: 'research', icon: '🧮', title: 'دانشجویان واجد شرایط آزمون جامع' },
  { kind: 'docs', cat: 'graduates', icon: '📎', title: 'مدارک دانشجویان' },

  // ── موج ۲: ۵۰ گزارش خانواده‌ها (منطق در r-*.ts) ──
  // آموزشی/مشروطی
  { kind: 'probation-violations', cat: 'probation', icon: '⚠️', title: 'تخلفات مشروطی', needsTerm: true },
  { kind: 'probation-chains', cat: 'probation', icon: '🔗', title: 'مشروطی متناوب و متوالی', needsTerm: true },
  { kind: 'unit-cap-violations', cat: 'probation', icon: '📏', title: 'عدم رعایت سقف و کف واحد', needsTerm: true },
  { kind: 'repeated-courses', cat: 'probation', icon: '🔁', title: 'دروس چندبار اخذشده' },
  // آموزشی/برنامه و نمره
  { kind: 'student-weekly-conflicts', cat: 'program', icon: '🗓', title: 'تداخل برنامه هفتگی دانشجویان', needsTerm: true },
  { kind: 'student-exam-conflicts', cat: 'program', icon: '📝', title: 'تداخل برنامه امتحانی', needsTerm: true },
  { kind: 'prereq-violations', cat: 'probation', icon: '⛓', title: 'عدم رعایت پیش‌نیاز/هم‌نیاز', needsTerm: true },
  { kind: 'course-grade-status', cat: 'probation', icon: '📋', title: 'وضعیت درس و نمره', needsTerm: true, customs: [{ key: 'gradeStatus', title: 'وضع نمره' }, { key: 'samaCode', title: 'کد سما' }] },
  { kind: 'enrollment-pick', cat: 'program', icon: '🧾', title: 'انتخاب واحد دانشجویان', needsTerm: true },
  // آموزشی/فهرست
  { kind: 'offered-course-roster', cat: 'program', icon: '👥', title: 'دانشجویان درس ارائه‌شده', needsTerm: true },
  { kind: 'top-students', cat: 'program', icon: '🏆', title: 'نفرات برتر (معدل کل)' },
  { kind: 'no-photo', cat: 'students', icon: '📷', title: 'دانشجویان فاقد عکس' },
  { kind: 'graduates-info', cat: 'graduates', icon: '🎓', title: 'اطلاعات دانش‌آموختگان' },
  // وضعیت و عملیات
  { kind: 'status-report', cat: 'students', icon: '📊', title: 'وضعیت دانشجویان' },
  { kind: 'major-change-report', cat: 'students', icon: '🔀', title: 'تغییر رشته' },
  { kind: 'status-change-report', cat: 'students', icon: '🔄', title: 'تغییر وضعیت' },
  { kind: 'gpa-refresh-preview', cat: 'program', icon: '🧮', title: 'به‌روزرسانی معدل نیمسال' },
  { kind: 'profile-refresh', cat: 'program', icon: '👤', title: 'به‌روزرسانی نیمرخ تحصیلی' },
  { kind: 'portal-export', cat: 'program', icon: '📡', title: 'ارسال به پرتال' },
  // امتحانات
  { kind: 'exam-session-sheet', cat: 'exams', icon: '📄', title: 'صورت‌جلسه امتحان', needsTerm: true },
  { kind: 'seat-numbers', cat: 'exams', icon: '💺', title: 'شماره صندلی', needsTerm: true },
  { kind: 'final-exam-schedule', cat: 'exams', icon: '🗓', title: 'برنامه امتحانات پایان ترم', needsTerm: true },
  { kind: 'grade-entry-report', cat: 'exams', icon: '✍️', title: 'ثبت نمره استادان', needsTerm: true },
  { kind: 'grade-deadline', cat: 'exams', icon: '⏰', title: 'زمان‌بندی ثبت نمرات', needsTerm: true },
  // کلاس‌ها
  { kind: 'empty-rooms', cat: 'classes', icon: '🏚', title: 'کلاس‌های خالی', needsTerm: true },
  { kind: 'weekly-timetable', cat: 'classes', icon: '🗓', title: 'برنامه هفتگی کلاس‌ها', needsTerm: true },
  { kind: 'room-conflicts', cat: 'classes', icon: '⚠️', title: 'تداخل برنامه کلاس‌ها', needsTerm: true },
  { kind: 'low-enrollment', cat: 'classes', icon: '📉', title: 'ظرفیت به حدنصاب نرسیده', needsTerm: true },
  { kind: 'makeup-courses', cat: 'classes', icon: '🩹', title: 'دروس جبرانی/پیش‌دانشگاهی' },
  // اساتید
  { kind: 'staff-list', cat: 'classes', icon: '👨‍🏫', title: 'اساتید', needsTerm: true },
  { kind: 'staff-courses', cat: 'classes', icon: '📚', title: 'استادان مدرس دروس', needsTerm: true },
  { kind: 'staff-timetable', cat: 'classes', icon: '🗓', title: 'برنامه هفتگی اساتید', needsTerm: true },
  // تشکیل کلاس استادان — معیار: ثبتِ حضور استاد برای جلسه (professor_class_attendance)
  { kind: 'prof-formation-summary', cat: 'classes', icon: '📊', title: 'تشکیل کلاس استادان (خلاصه)', needsTerm: true },
  { kind: 'prof-formation-detail', cat: 'classes', icon: '📚', title: 'تشکیل کلاس استادان (به تفکیک درس)', needsTerm: true },
  { kind: 'prof-formation-none', cat: 'classes', icon: '🚫', title: 'استادان بدون جلسهٔ تشکیل‌شده', needsTerm: true },
  { kind: 'prof-sessions-unformed', cat: 'classes', icon: '⏳', title: 'جلسات تشکیل‌نشده', needsTerm: true, customs: [{ key: 'dateFrom', title: 'از تاریخ' }, { key: 'dateTo', title: 'تا تاریخ' }] },
  { kind: 'attendance-list', cat: 'classes', icon: '📝', title: 'حضور و غیاب', needsTerm: true },
  // مالی
  { kind: 'tuition-tariff', cat: 'finance-tuition', icon: '💰', title: 'تعرفه تحصیلی', needsTerm: true },
  { kind: 'tuition-statement', cat: 'finance-tuition', icon: '🧾', title: 'صورت‌حساب شهریه', needsTerm: true },
  // ── گزارش‌های پرداختی (هم‌ریخت با اسناد رسمی سما) ──
  { kind: 'total-payments', cat: 'finance', icon: '📊', title: 'گزارش کل پرداختی دانشجویان', needsTerm: true },
  { kind: 'student-payments', cat: 'finance', icon: '🧾', title: 'گزارش پرداختی دانشجویان (تفصیلی)', needsTerm: true },
  { kind: 'term-payments', cat: 'finance', icon: '💳', title: 'گزارش مبلغ پرداختی نیمسال', needsTerm: true },
  { kind: 'accounting-voucher', cat: 'finance', icon: '📑', title: 'سند حسابداری (دفتر روزنامه)', needsTerm: true, customs: [{ key: 'voucherNo', title: 'شماره سند' }] },
  { kind: 'term-financial', cat: 'finance-tuition', icon: '📈', title: 'گزارش مالی نیمسال (تجمیعی)', needsTerm: true },
  { kind: 'tuition-overview', cat: 'finance-tuition', icon: '🧮', title: 'مدیریت کلان وضعیت شهریه (هر دانشجو)', needsTerm: true },
  { kind: 'tuition-faculty-detail', cat: 'finance-tuition', icon: '🏛️', title: 'تفصیلی مالی (دانشکده × مقطع)', needsTerm: true },
  // فرمِ رسمیِ سیستم قدیم (fqTrDaTe2) — دقیقاً همان ۱۴ ستون
  { kind: 'semester-detail', cat: 'finance-tuition', icon: '🧾', title: 'گزارش تفصیلی مالی دانشجویان در نیمسال', needsTerm: true },
  { kind: 'semester-major-detail', cat: 'finance-tuition', icon: '📐', title: 'گزارش مالی نیمسال (رشته × نیمسال ورود)', needsTerm: true },
  { kind: 'faculty-financial', cat: 'finance-tuition', icon: '🏢', title: 'گزارش مالی دانشکده‌ها', needsTerm: true },
  { kind: 'semester-financial', cat: 'finance-tuition', icon: '🧮', title: 'گزارش مالی نیمسال (تجمیع ورودی‌ها)', needsTerm: true },
  { kind: 'major-financial', cat: 'finance-tuition', icon: '📚', title: 'گزارش مالی نیمسال (مقطع × رشته)', needsTerm: true },
  // ── گزارش‌های مالیِ کلان (r-finance-statements) ──
  // دسته‌هایی که در سیستم قدیم بود و در آفاق نبود: فروش، سود و زیان، ترازنامه،
  // نقدینگی، پیمانکاری، بیمه/حقوقی/VAT، دفتر روزنامه، کالا، هزینه، تخصیص، درآمد.
  { kind: 'sales-report', cat: 'finance', icon: '🧾', title: 'فروش مالی (خدمات آموزشی)', needsTerm: true },
  { kind: 'income-statement', cat: 'finance', icon: '📈', title: 'صورت سود و زیان', needsTerm: true },
  { kind: 'costing-report', cat: 'finance', icon: '🧮', title: 'بهای تمام‌شده و حاشیه', needsTerm: true },
  { kind: 'budget-variance', cat: 'finance', icon: '🎯', title: 'انحراف بودجه', needsTerm: true },
  { kind: 'balance-sheet', cat: 'finance', icon: '⚖️', title: 'ترکیب مطالبات و تعهدات', needsTerm: true },
  // cashFlowRows فیلتر ترم را پشتیبانی میکند — پس کارت آن هم needsTerm میگیرد
  { kind: 'cash-flow', cat: 'finance', icon: '💧', title: 'صورت جریان نقدی (دریافت و پرداخت)', needsTerm: true },
  { kind: 'contractor-report', cat: 'finance-ops', icon: '🏗️', title: 'پیمانکاران و قرارداد‌ها', needsTerm: true },
  { kind: 'contractor-settlement', cat: 'finance-ops', icon: '🧾', title: 'ماه‌حساب پیمانکاران', needsTerm: true },
  { kind: 'insurance-report', cat: 'finance-ops', icon: '🛡️', title: 'بیمه و کسورات حق‌التدریس', needsTerm: true },
  { kind: 'legal-report', cat: 'finance-ops', icon: '⚖️', title: 'پرونده‌های حقوقی' },
  { kind: 'vat-report', cat: 'finance', icon: '🏷️', title: 'مالیات بر ارزش افزوده', needsTerm: true },
  { kind: 'general-ledger', cat: 'finance', icon: '📚', title: 'ریز دفتر کل', needsTerm: true },
  { kind: 'daily-journal', cat: 'finance', icon: '📅', title: 'گزارش روزانهٔ مالی', needsTerm: true },
  { kind: 'inventory-report', cat: 'finance-ops', icon: '📦', title: 'موجودی کالا' },
  { kind: 'company-expenses', cat: 'finance', icon: '💸', title: 'هزینه‌های شرکت', needsTerm: true },
  { kind: 'allocation-report', cat: 'finance', icon: '🔀', title: 'تخصیص هزینه‌های مشترک', needsTerm: true },
  { kind: 'revenue-hierarchy', cat: 'finance', icon: '🏛️', title: 'درآمد به تفکیک سلسله‌مراتب دانشکده/رشته', needsTerm: true },
  // ── دفتر کلِ دوطرفه (r-gl): تراز آزمایشی، ترازنامه، صورت سود و زیان ──
  // ترازنامه نیمسال الزامی ندارد (تاریخِ «تا پایان» می‌گیرد)، اما انتخاب ترم
  // تاریخِ as-of را تعیین می‌کند؛ به همین دلیل فیلتر ترم برایش نمایش داده می‌شود.
  { kind: 'gl-trial-balance', cat: 'finance', icon: '🧮', title: 'تراز آزمایشی دفتر کل', needsTerm: true },
  { kind: 'gl-balance-sheet', cat: 'finance', icon: '⚖️', title: 'ترازنامه' },
  { kind: 'gl-income-statement', cat: 'finance', icon: '📈', title: 'صورت سود و زیان', needsTerm: true },
  // پژوهش
  { kind: 'proposal-cap', cat: 'research', icon: '🎓', title: 'ظرفیت پروپوزال استادان', soon: true },
  { kind: 'defenses', cat: 'research', icon: '🎤', title: 'لیست دفاعیات' },
  { kind: 'proposals', cat: 'research', icon: '📄', title: 'پروپوزال' },
  { kind: 'seminars', cat: 'research', icon: '💬', title: 'سمینار', soon: true },
  // شورا و مکاتبات
  { kind: 'council-edu', cat: 'council', icon: '🏛', title: 'شورای آموزشی', needsTerm: true },
  { kind: 'discipline', cat: 'council', icon: '⚖', title: 'کمیته انضباطی', soon: true },
  { kind: 'letter-templates', cat: 'council', icon: '📄', title: 'قالب‌های مکاتبات' },
  { kind: 'pending-requests', cat: 'council', icon: '⏳', title: 'درخواست‌های درانتظار' },
  { kind: 'transcript-card', cat: 'exams', icon: '🎓', title: 'کارنامه دانشجویان' },
  { kind: 'exam-entry-card', cat: 'exams', icon: '🎟', title: 'کارت ورود به جلسه', needsTerm: true },
  // مدارک و دانش‌آموختگان
  { kind: 'student-card', cat: 'graduates', icon: '🪪', title: 'کارت دانشجویی' },
  { kind: 'study-cert', cat: 'graduates', icon: '📜', title: 'گواهی اشتغال به تحصیل' },
  { kind: 'edu-confirm', cat: 'graduates', icon: '✅', title: 'تاییدیه تحصیلی' },
  { kind: 'grad-cert', cat: 'graduates', icon: '🎓', title: 'گواهی پایان تحصیلات' },
  { kind: 'military-defer', cat: 'graduates', icon: '🎖', title: 'معافیت تحصیلی' },
  { kind: 'finance-worklist', cat: 'finance', icon: '🗂️', title: 'کارتابل مالی (مانده دانشجویان)', customs: [{ key: 'onlyDebtors', title: 'فقط بدهکار (1)' }] },
  { kind: 'payroll-overview', cat: 'finance-teaching', icon: '💵', title: 'حق‌التدریس اساتید', needsTerm: true },
  { kind: 'bi-teaching-quality', cat: 'finance-teaching', icon: '🎯', title: 'کیفیت تدریس اساتید (BI)' },
  { kind: 'bi-facilities', cat: 'finance-teaching', icon: '🏫', title: 'امکانات کلاس‌ها (BI)' },
  { kind: 'graduation-dossiers', cat: 'graduates', icon: '🎓', title: 'پرونده‌های فراغت‌التحصیل', customs: [{ key: 'dossierStatus', title: 'وضعیت (کد)' }] },
  { kind: 'grade-audit-log', cat: 'program', icon: '📜', title: 'لاگ تغییرات نمرات', needsTerm: true },
  { kind: 'third-attempt', cat: 'probation', icon: '🔁', title: 'دروس بار سوم (مردودی دو بار)', needsTerm: true },
];

export const NEW_KINDS = new Set(['finance-worklist', 'payroll-overview', 'bi-teaching-quality', 'bi-facilities', 'graduation-dossiers', 'grade-audit-log', 'probation-violations', 'probation-chains', 'unit-cap-violations', 'repeated-courses', 'student-weekly-conflicts', 'student-exam-conflicts', 'prereq-violations', 'course-grade-status', 'enrollment-pick', 'offered-course-roster', 'top-students', 'no-photo', 'graduates-info', 'status-report', 'major-change-report', 'status-change-report', 'gpa-refresh-preview', 'profile-refresh', 'portal-export', 'exam-session-sheet', 'seat-numbers', 'final-exam-schedule', 'grade-entry-report', 'grade-deadline', 'empty-rooms', 'weekly-timetable', 'room-conflicts', 'low-enrollment', 'makeup-courses', 'staff-list', 'staff-courses', 'staff-timetable', 'attendance-list', 'tuition-tariff', 'tuition-statement', 'pending-requests', 'defenses', 'proposals', 'council-edu', 'letter-templates', 'transcript-card', 'exam-entry-card', 'student-card', 'study-cert', 'edu-confirm', 'grad-cert', 'military-defer']);
