export type NotificationChannel = 'SMS' | 'BALE' | 'EITAA' | 'TELEGRAM' | 'EMAIL' | 'SOROUSH' | 'INAPP';

export interface NotificationTemplateItem {
 id: number;
 eventCode: string;
 title: string;
 channel: NotificationChannel;
 templateText: string;
 isActive: boolean;
 allowedVariables: { tag: string; label: string; sampleValue: string }[];
 updatedAt: string;
}

export const INITIAL_TEMPLATES: NotificationTemplateItem[] = [
 {
 id: 1,
 eventCode: 'EXAM_ABSENCE',
 title: 'ثبت غیبت در جلسه آزمون پایان‌ترم',
 channel: 'SMS',
 templateText:
 'دانشجوی گرامی {نام_دانشجو}، غیبت شما در آزمون درس {نام_درس} ثبت گردید. شما حداکثر تا تاریخ {مهلت_ارائه_مدرک} فرصت دارید گواهی پزشکی خود را در پورتال {لینک_سامانه} بارگذاری فرمایید.',
 isActive: true,
 allowedVariables: [
 { tag: '{نام_دانشجو}', label: 'نام دانشجو', sampleValue: 'علی رضایی اصل' },
 { tag: '{نام_درس}', label: 'عنوان درس', sampleValue: 'ریاضی عمومی ۱' },
 { tag: '{تاریخ_امتحان}', label: 'تاریخ امتحان', sampleValue: '۱۴۰۵/۱۰/۱۸' },
 { tag: '{ساعت_امتحان}', label: 'ساعت آزمون', sampleValue: '۰۸:۳۰ الی ۱۰:۳۰' },
 { tag: '{مهلت_ارائه_مدرک}', label: 'مهلت ارائه مدرک', sampleValue: '۱۴۰۵/۱۰/۲۰ (۴۸ ساعت)' },
 { tag: '{نام_دانشکده}', label: 'نام دانشکده', sampleValue: 'دانشکده مهندسی و علوم پایه' },
 { tag: '{لینک_سامانه}', label: 'لینک سامانه', sampleValue: 'afagh.ac.ir/requests' },
 ],
 updatedAt: '۱۴۰۵/۰۸/۲۸ - ۱۰:۳۰',
 },
 {
 id: 2,
 eventCode: 'GRADE_SUBMITTED',
 title: 'ثبت نمره نهایی و بازه اعتراض',
 channel: 'SMS',
 templateText:
 '{نام_دانشجو} عزیز، نمره درس {نام_درس} توسط استاد ثبت شد. نمره شما: {نمره}. مهلت ثبت اعتراض در سامانه تا تاریخ {مهلت_ارائه_مدرک} می‌باشد.',
 isActive: true,
 allowedVariables: [
 { tag: '{نام_دانشجو}', label: 'نام دانشجو', sampleValue: 'علی رضایی اصل' },
 { tag: '{نام_درس}', label: 'عنوان درس', sampleValue: 'مبانی برنامه‌نویسی' },
 { tag: '{نمره}', label: 'نمره خام', sampleValue: '۱۸.۵۰' },
 { tag: '{مهلت_ارائه_مدرک}', label: 'مهلت اعتراض', sampleValue: '۱۴۰۵/۱۱/۰۴' },
 { tag: '{لینک_سامانه}', label: 'لینک سامانه', sampleValue: 'afagh.ac.ir/grades' },
 ],
 updatedAt: '۱۴۰۵/۰۸/۱۵ - ۱۲:۰۰',
 },
 {
 id: 3,
 eventCode: 'MAKEUP_SESSION',
 title: 'اطلاع‌رسانی تشکیل کلاس جبرانی',
 channel: 'SMS',
 templateText:
 'دانشجوی گرامی {نام_دانشجو}، جلسه جبرانی درس {نام_درس} در تاریخ {تاریخ_امتحان} ساعت {ساعت_امتحان} در محل {نام_دانشکده} تشکیل خواهد شد.',
 isActive: true,
 allowedVariables: [
 { tag: '{نام_دانشجو}', label: 'نام دانشجو', sampleValue: 'علی رضایی اصل' },
 { tag: '{نام_درس}', label: 'عنوان درس', sampleValue: 'سیستم‌های عامل' },
 { tag: '{تاریخ_امتحان}', label: 'تاریخ جبرانی', sampleValue: '۱۴۰۵/۰۹/۰۸' },
 { tag: '{ساعت_امتحان}', label: 'ساعت جبرانی', sampleValue: '۱۳:۳۰ الی ۱۵:۳۰' },
 { tag: '{نام_دانشکده}', label: 'کلاس و سالن', sampleValue: 'کلاس ۳۰۴ آموزش' },
 ],
 updatedAt: '۱۴۰۵/۰۸/۲۰ - ۱۴:۱۵',
 },
 {
 id: 4,
 eventCode: 'EXAM_CARD_RELEASED',
 title: 'فعال‌سازی کارت ورود به جلسه آزمون',
 channel: 'SMS',
 templateText:
 '{نام_دانشجو} گرامی، کارت ورود به جلسه امتحانات پایان‌ترم شما صادر گردید. جهت مشاهده شماره صندلی و سالن آزمون به {لینک_سامانه} مراجعه فرمایید.',
 isActive: true,
 allowedVariables: [
 { tag: '{نام_دانشجو}', label: 'نام دانشجو', sampleValue: 'علی رضایی اصل' },
 { tag: '{لینک_سامانه}', label: 'لینک سامانه', sampleValue: 'afagh.ac.ir/student/exam-card' },
 ],
 updatedAt: '۱۴۰۵/۰۸/۰۱ - ۰۹:۰۰',
 },
 {
 id: 5,
 eventCode: 'PROBATION_WARNING',
 title: 'اخطار مشروطی و وضعیت تحصیلی',
 channel: 'SMS',
 templateText:
 'اخطار آموزشی: {نام_دانشجو} محترم، با توجه به افت معدل نیمسال، وضعیت شما در حالت مشروط قرار گرفت. جهت پیگیری به اداره آموزش {نام_دانشکده} مراجعه نمایید.',
 isActive: true,
 allowedVariables: [
 { tag: '{نام_دانشجو}', label: 'نام دانشجو', sampleValue: 'علی رضایی اصل' },
 { tag: '{نام_دانشکده}', label: 'نام دانشکده', sampleValue: 'دانشکده مهندسی' },
 ],
 updatedAt: '۱۴۰۵/۰۷/۱۰ - ۱۱:۳۰',
 },
 {
 id: 6,
 eventCode: 'GRADE_DEADLINE_WARNING',
 title: 'یادآوری مهلت ثبت نمرات به استاد',
 channel: 'SMS',
 templateText:
 'استاد محترم {نام_استاد}، مهلت ثبت و نهایی کردن نمرات درس {نام_درس} تا تاریخ {تاریخ_ددلاین} ({ساعت_باقیمانده} مانده) می‌باشد. لطفاً پیش از پایان مهلت قانونی نسبت به نهایی‌سازی لیست‌ها در سامانه اقدام فرمایید: {لینک_سامانه}',
 isActive: true,
 allowedVariables: [
 { tag: '{نام_استاد}', label: 'نام استاد', sampleValue: 'دکتر علیرضا رضایی' },
 { tag: '{نام_درس}', label: 'نام درس', sampleValue: 'ساختمان داده‌ها و الگوریتم‌ها' },
 { tag: '{تاریخ_ددلاین}', label: 'تاریخ مهلت', sampleValue: '۱۴۰۵/۱۱/۰۵' },
 { tag: '{ساعت_باقیمانده}', label: 'زمان باقی‌مانده', sampleValue: '۲۴ ساعت' },
 { tag: '{نام_دانشکده}', label: 'دانشکده', sampleValue: 'مهندسی کامپیوتر' },
 { tag: '{لینک_سامانه}', label: 'لینک سامانه', sampleValue: 'afagh.ac.ir/professor/grades' },
 ],
 updatedAt: '۱۴۰۵/۰۸/۳۰ - ۱۸:۲۰',
 },
 {
 id: 7,
 eventCode: 'PROFESSOR_EXAM_ABSENCE',
 title: 'اخطار عدم حضور استاد در جلسه آزمون',
 channel: 'SMS',
 templateText:
 'استاد گرامی {نام_استاد}، عدم حضور شما در جلسه آزمون درس {نام_درس} مورخ {تاریخ_امتحان} توسط رئیس حوزه امتحانات ثبت گردید. طبق آیین‌نامه، مستندات خود را ظرف ۴۸ ساعت به مدیریت آموزش {نام_دانشکده} ارائه فرمایید.',
 isActive: true,
 allowedVariables: [
 { tag: '{نام_استاد}', label: 'نام استاد', sampleValue: 'دکتر محمدرضا صادقی' },
 { tag: '{نام_درس}', label: 'نام درس', sampleValue: 'مبانی برنامه‌نویسی' },
 { tag: '{تاریخ_امتحان}', label: 'تاریخ امتحان', sampleValue: '۱۴۰۵/۱۰/۱۸' },
 { tag: '{نام_دانشکده}', label: 'دانشکده', sampleValue: 'دانشکده مهندسی' },
 { tag: '{لینک_سامانه}', label: 'لینک سامانه', sampleValue: 'afagh.ac.ir/professor' },
 ],
 updatedAt: '۱۴۰۵/۰۸/۳۰ - ۱۸:۳۰',
 },
 {
 id: 8,
 eventCode: 'BYPASS_SUBMITTED',
 title: 'درخواست ثبت درس بدون رعایت محدودیت (به مدیر گروه)',
 channel: 'SMS',
 templateText:
 'مدیر گروه محترم {نام_مدیر_گروه}، درخواست {نام_دانشجو} برای ثبت درس «{نام_درس}» بدون رعایت {نوع_محدودیت} ثبت شد. مهلت بررسی: {مهلت_پاسخ}. لطفاً از {لینک_سامانه} اقدام فرمایید.',
 isActive: true,
 allowedVariables: [
 { tag: '{نام_مدیر_گروه}', label: 'نام مدیر گروه', sampleValue: 'دکتر حسن کریمی' },
 { tag: '{نام_دانشجو}', label: 'نام دانشجو', sampleValue: 'علی رضایی اصل' },
 { tag: '{نام_درس}', label: 'عنوان درس', sampleValue: 'ساختمان داده‌ها' },
 { tag: '{نوع_محدودیت}', label: 'نوع محدودیت (پیش‌نیاز/تداخل امتحانی)', sampleValue: 'پیش‌نیاز' },
 { tag: '{مهلت_پاسخ}', label: 'مهلت پاسخ', sampleValue: '۱۴۰۵/۰۷/۳۰ - ۱۲:۰۰' },
 { tag: '{لینک_سامانه}', label: 'لینک سامانه', sampleValue: 'afagh.ac.ir/group-manager/bypass' },
 ],
 updatedAt: '۱۴۰۵/۰۷/۲۸ - ۱۲:۰۰',
 },
 {
 id: 9,
 eventCode: 'BYPASS_REMINDER_MANAGER',
 title: 'یادآوری مهلت بررسی درخواست بدون رعایت محدودیت (مدیر گروه)',
 channel: 'SMS',
 templateText:
 'مدیر گروه محترم {نام_مدیر_گروه}، درخواست {نام_دانشجو} برای درس «{نام_درس}» هنوز بررسی نشده و {ساعت_باقیمانده} تا ارجاع به کارشناس آموزش باقی است. لطفاً از {لینک_سامانه} تصمیم‌گیری فرمایید.',
 isActive: true,
 allowedVariables: [
 { tag: '{نام_مدیر_گروه}', label: 'نام مدیر گروه', sampleValue: 'دکتر حسن کریمی' },
 { tag: '{نام_دانشجو}', label: 'نام دانشجو', sampleValue: 'علی رضایی اصل' },
 { tag: '{نام_درس}', label: 'عنوان درس', sampleValue: 'ساختمان داده‌ها' },
 { tag: '{ساعت_باقیمانده}', label: 'زمان باقی‌مانده', sampleValue: '۱۲ ساعت' },
 { tag: '{لینک_سامانه}', label: 'لینک سامانه', sampleValue: 'afagh.ac.ir/group-manager/bypass' },
 ],
 updatedAt: '۱۴۰۵/۰۷/۲۸ - ۱۲:۰۰',
 },
 {
 id: 10,
 eventCode: 'BYPASS_ESCALATED_TO_EXPERT',
 title: 'ارجاع درخواست بدون رعایت محدودیت به کارشناس آموزش رشته',
 channel: 'SMS',
 templateText:
 'کارشناس محترم آموزش {نام_کارشناس}، درخواست {نام_دانشجو} برای ثبت درس «{نام_درس}» بدون رعایت {نوع_محدودیت} به دلیل عدم پاسخ مدیر گروه به شما ارجاع شد. مهلت بررسی: {مهلت_پاسخ}. لطفاً از {لینک_سامانه} اقدام فرمایید.',
 isActive: true,
 allowedVariables: [
 { tag: '{نام_کارشناس}', label: 'نام کارشناس آموزش', sampleValue: 'خانم مریم احمدی' },
 { tag: '{نام_دانشجو}', label: 'نام دانشجو', sampleValue: 'علی رضایی اصل' },
 { tag: '{نام_درس}', label: 'عنوان درس', sampleValue: 'ساختمان داده‌ها' },
 { tag: '{نوع_محدودیت}', label: 'نوع محدودیت (پیش‌نیاز/تداخل امتحانی)', sampleValue: 'پیش‌نیاز' },
 { tag: '{مهلت_پاسخ}', label: 'مهلت پاسخ', sampleValue: '۱۴۰۵/۰۷/۳۰ - ۱۲:۰۰' },
 { tag: '{لینک_سامانه}', label: 'لینک سامانه', sampleValue: 'afagh.ac.ir/expert/bypass' },
 ],
 updatedAt: '۱۴۰۵/۰۷/۲۸ - ۱۲:۰۰',
 },
 {
 id: 11,
 eventCode: 'BYPASS_REMINDER_EXPERT',
 title: 'یادآوری مهلت بررسی درخواست بدون رعایت محدودیت (کارشناس آموزش)',
 channel: 'SMS',
 templateText:
 'کارشناس محترم آموزش {نام_کارشناس}، درخواست {نام_دانشجو} برای درس «{نام_درس}» هنوز بررسی نشده و {ساعت_باقیمانده} تا رد خودکار باقی است. لطفاً از {لینک_سامانه} تصمیم‌گیری فرمایید.',
 isActive: true,
 allowedVariables: [
 { tag: '{نام_کارشناس}', label: 'نام کارشناس آموزش', sampleValue: 'خانم مریم احمدی' },
 { tag: '{نام_دانشجو}', label: 'نام دانشجو', sampleValue: 'علی رضایی اصل' },
 { tag: '{نام_درس}', label: 'عنوان درس', sampleValue: 'ساختمان داده‌ها' },
 { tag: '{ساعت_باقیمانده}', label: 'زمان باقی‌مانده', sampleValue: '۱۰ ساعت' },
 { tag: '{لینک_سامانه}', label: 'لینک سامانه', sampleValue: 'afagh.ac.ir/expert/bypass' },
 ],
 updatedAt: '۱۴۰۵/۰۷/۲۸ - ۱۲:۰۰',
 },
 {
 id: 12,
 eventCode: 'BYPASS_STUDENT_FOLLOWUP_WARNING',
 title: 'هشدار پیگیری فوری درخواست بدون رعایت محدودیت (دانشجو)',
 channel: 'SMS',
 templateText:
 '{نام_دانشجو} گرامی، درخواست شما برای ثبت درس «{نام_درس}» بدون رعایت {نوع_محدودیت} هنوز بررسی نشده است. لطفاً سریعاً از آموزش رشته پیگیری کنید، وگرنه این درس برایتان ثبت نخواهد شد. (مهلت: {ساعت_باقیمانده})',
 isActive: true,
 allowedVariables: [
 { tag: '{نام_دانشجو}', label: 'نام دانشجو', sampleValue: 'علی رضایی اصل' },
 { tag: '{نام_درس}', label: 'عنوان درس', sampleValue: 'ساختمان داده‌ها' },
 { tag: '{نوع_محدودیت}', label: 'نوع محدودیت (پیش‌نیاز/تداخل امتحانی)', sampleValue: 'پیش‌نیاز' },
 { tag: '{ساعت_باقیمانده}', label: 'زمان باقی‌مانده', sampleValue: '۳ ساعت' },
 ],
 updatedAt: '۱۴۰۵/۰۷/۲۸ - ۱۲:۰۰',
 },
 {
 id: 13,
 eventCode: 'BYPASS_REJECTED',
 title: 'رد درخواست بدون رعایت محدودیت (دستی)',
 channel: 'SMS',
 templateText:
 '{نام_دانشجو} گرامی، درخواست ثبت درس «{نام_درس}» بدون رعایت {نوع_محدودیت} رد شد. دلیل: {دلیل_رد}. {توضیح_تکمیلی} این درس طبق قوانین آموزشی برایتان ثبت نشد.',
 isActive: true,
 allowedVariables: [
 { tag: '{نام_دانشجو}', label: 'نام دانشجو', sampleValue: 'علی رضایی اصل' },
 { tag: '{نام_درس}', label: 'عنوان درس', sampleValue: 'ساختمان داده‌ها' },
 { tag: '{نوع_محدودیت}', label: 'نوع محدودیت (پیش‌نیاز/تداخل امتحانی)', sampleValue: 'پیش‌نیاز' },
 { tag: '{دلیل_رد}', label: 'دلیل رد', sampleValue: 'معدل پایین ترم قبل' },
 { tag: '{توضیح_تکمیلی}', label: 'توضیح تکمیلی کارشناس (اختیاری)', sampleValue: '' },
 ],
 updatedAt: '۱۴۰۵/۰۷/۲۸ - ۱۲:۰۰',
 },
 {
 id: 14,
 eventCode: 'BYPASS_AUTO_REJECTED',
 title: 'رد خودکار درخواست بدون رعایت محدودیت (بدون پاسخ در مهلت)',
 channel: 'SMS',
 templateText:
 '{نام_دانشجو} گرامی، درس «{نام_درس}» به دلیل عدم رعایت {نوع_محدودیت} و طبق قوانین آموزشی برایتان ثبت نشد (بدون پاسخ در مهلت تعیین‌شده). برای پیگیری به آموزش {نام_رشته} مراجعه کنید.',
 isActive: true,
 allowedVariables: [
 { tag: '{نام_دانشجو}', label: 'نام دانشجو', sampleValue: 'علی رضایی اصل' },
 { tag: '{نام_درس}', label: 'عنوان درس', sampleValue: 'ساختمان داده‌ها' },
 { tag: '{نوع_محدودیت}', label: 'نوع محدودیت (پیش‌نیاز/تداخل امتحانی)', sampleValue: 'پیش‌نیاز' },
 { tag: '{نام_رشته}', label: 'نام رشته', sampleValue: 'مهندسی کامپیوتر' },
 ],
 updatedAt: '۱۴۰۵/۰۷/۲۸ - ۱۲:۰۰',
 },
 {
 id: 15,
 eventCode: 'BYPASS_APPROVED',
 title: 'تأیید درخواست بدون رعایت محدودیت و ثبت درس',
 channel: 'SMS',
 templateText:
 '{نام_دانشجو} گرامی، درخواست ثبت درس «{نام_درس}» بدون رعایت {نوع_محدودیت} تأیید شد و درس به‌صورت خودکار در کارنامه انتخاب واحد شما ثبت گردید.',
 isActive: true,
 allowedVariables: [
 { tag: '{نام_دانشجو}', label: 'نام دانشجو', sampleValue: 'علی رضایی اصل' },
 { tag: '{نام_درس}', label: 'عنوان درس', sampleValue: 'ساختمان داده‌ها' },
 { tag: '{نوع_محدودیت}', label: 'نوع محدودیت (پیش‌نیاز/تداخل امتحانی)', sampleValue: 'پیش‌نیاز' },
 ],
 updatedAt: '۱۴۰۵/۰۷/۲۸ - ۱۲:۰۰',
 },
 {
 id: 16,
 eventCode: 'BYPASS_VICE_NOTICE',
 title: 'گزارش درخواست‌های رد خودکار (معاون آموزش)',
 channel: 'INAPP',
 templateText:
 'معاون محترم آموزش {نام_معاون}، تعداد {تعداد_درخواست} درخواست بدون رعایت محدودیت در مهلت پاسخ‌دهی بی‌پاسخ ماند و به‌صورت خودکار رد شد. جهت بررسی و در صورت نیاز تأیید یا بازگرداندن، از {لینک_سامانه} اقدام فرمایید.',
 isActive: true,
 allowedVariables: [
 { tag: '{نام_معاون}', label: 'نام معاون آموزش', sampleValue: 'دکتر سعید نوری' },
 { tag: '{تعداد_درخواست}', label: 'تعداد درخواست رد‌شده', sampleValue: '۵' },
 { tag: '{لینک_سامانه}', label: 'لینک سامانه', sampleValue: 'afagh.ac.ir/vice/bypass' },
 ],
 updatedAt: '۱۴۰۵/۰۷/۲۸ - ۱۲:۰۰',
 },
];

export interface IntegrationSettingsProps {
 bbb: { url: string; secret: string; moodleUrl: string; moodleToken: string; autoRecord: boolean };
 bots: {
 baleToken: string; baleChannel: string;
 eitaaToken: string; eitaaChannel: string;
 telegramToken: string; telegramChannel: string;
 soroushToken: string; soroushChannel: string;
 smsProvider: string; smsApiKey: string; smsSender: string;
 };
 pay: { provider: string; terminalId: string; merchantId: string; merchantKey: string; callbackUrl: string; sandbox: boolean; wagePercent: string };
}
