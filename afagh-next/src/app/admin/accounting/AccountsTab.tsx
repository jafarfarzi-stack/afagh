'use client';

// تبِ «حساب‌های دفتر کل» — استخراج‌شده از AccountingClient (اقدام ۴ موج ۲ — فاز ۳)
import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import { faNum } from '@/lib/report-format';
import { notify } from '@/lib/ui-feedback';
import { createAccountAction, setAccountFlagAction } from './actions';
import {
  ACCOUNT_TYPES,
  ACCOUNT_TYPE_FA,
  SIDE_FA,
  toLatinDigits,
  Card,
  ErrorBox,
  EmptyRow,
  type AccountRow,
} from './accounting-shared';

export default function AccountsTab({ accounts }: { accounts: AccountRow[] }) {
 const router = useRouter();
 const [pending, start] = useTransition();
 const [busy, setBusy] = useState<string | null>(null);
 const [error, setError] = useState('');
 const [query, setQuery] = useState('');
 const [typeFilter, setTypeFilter] = useState('');

 const [code, setCode] = useState('');
 const [name, setName] = useState('');
 const [type, setType] = useState<string>('ASSET');
 const [side, setSide] = useState<string>('DEBIT');
 const [parentId, setParentId] = useState('');
 const [isPostable, setIsPostable] = useState(true);

 const byId = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
 const visible = useMemo(() => {
 const q = toLatinDigits(query.trim()).toLowerCase();
 return accounts.filter((a) => {
 if (typeFilter && a.type !== typeFilter) return false;
 if (!q) return true;
 return a.code.includes(q) || a.name.toLowerCase().includes(q);
 });
 }, [accounts, query, typeFilter]);

 const submit = () => {
 setError('');
 const cleanCode = toLatinDigits(code).replace(/[^\d]/g, '');
 if (!/^\d{1,20}$/.test(cleanCode)) {
 setError('کد حساب باید فقط رقم و بین ۱ تا ۲۰ رقم باشد.');
 return;
 }
 if (name.trim().length < 2) {
 setError('نام حساب باید دست‌کم ۲ نویسه باشد.');
 return;
 }
 start(async () => {
 const res = await createAccountAction({
 code: cleanCode,
 name,
 type,
 normalSide: side,
 parentId: parentId ? Number(parentId) : null,
 isPostable,
 });
 if (!res.ok) {
 setError(((res.error || 'ثبتِ حساب ناموفق بود.') + ((res as any).nextStep ? ' — ' + (res as any).nextStep : '')));
 notify(((res.error || 'ثبتِ حساب ناموفق بود.') + ((res as any).nextStep ? ' ' + (res as any).nextStep : '')), 'error');
 return;
 }
 notify('حساب جدید به کدینگ افزوده شد.', 'success');
 setCode('');
 setName('');
 setParentId('');
 setIsPostable(true);
 router.refresh();
 });
 };

 const toggle = (row: AccountRow, field: 'isActive' | 'isPostable') => {
 setError('');
 const key = `${row.id}:${field}`;
 setBusy(key);
 const value = field === 'isActive' ? !row.isActive : !row.isPostable;
 start(async () => {
 const res = await setAccountFlagAction({ id: row.id, field, value });
 setBusy(null);
 if (!res.ok) {
 setError(((res.error || 'تغییرِ وضعیت ناموفق بود.') + ((res as any).nextStep ? ' — ' + (res as any).nextStep : '')));
 notify(((res.error || 'تغییرِ وضعیت ناموفق بود.') + ((res as any).nextStep ? ' ' + (res as any).nextStep : '')), 'error');
 return;
 }
 notify(field === 'isActive' ? 'وضعیتِ فعال بودنِ حساب تغییر کرد.' : 'وضعیتِ قابل‌سند بودنِ حساب تغییر کرد.', 'success');
 router.refresh();
 });
 };

 return (
 <div className="space-y-4">
 <Card
 title="افزودن حساب"
 desc="کد حساب در هر دانشگاه یکتاست. حسابِ تجمیعی (غیرقابلِ سند) را برای سرفصل‌ها بسازید و گردش را روی حساب‌های برگِ قابلِ سند بزنید."
 >
 <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
 <label className="block">
 <span className="text-2xs font-bold text-slate-600">کد حساب</span>
 <input
 dir="ltr"
 inputMode="numeric"
 className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-center font-mono text-sm"
 value={code}
 placeholder="مثلاً 1102"
 onChange={(e) => setCode(e.target.value)}
 />
 </label>
 <label className="block sm:col-span-2">
 <span className="text-2xs font-bold text-slate-600">نام حساب</span>
 <input
 className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm"
 value={name}
 placeholder="مثلاً حساب‌های دریافتنی دانشجویان — شعبهٔ مرکزی"
 onChange={(e) => setName(e.target.value)}
 />
 </label>
 <label className="block">
 <span className="text-2xs font-bold text-slate-600">نوع حساب</span>
 <select
 className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm"
 value={type}
 onChange={(e) => {
 setType(e.target.value);
 setSide(['LIABILITY', 'EQUITY', 'REVENUE'].includes(e.target.value) ? 'CREDIT' : 'DEBIT');
 }}
 >
 {ACCOUNT_TYPES.map((t) => (
 <option key={t} value={t}>
 {ACCOUNT_TYPE_FA[t]}
 </option>
 ))}
 </select>
 </label>
 <label className="block">
 <span className="text-2xs font-bold text-slate-600">طرفِ طبیعی</span>
 <select
 className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm"
 value={side}
 onChange={(e) => setSide(e.target.value)}
 >
 <option value="DEBIT">بدهکار</option>
 <option value="CREDIT">بستانکار</option>
 </select>
 </label>
 <label className="block">
 <span className="text-2xs font-bold text-slate-600">حساب والد (اختیاری)</span>
 <select
 className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm"
 value={parentId}
 onChange={(e) => setParentId(e.target.value)}
 >
 <option value="">— سطحِ اول —</option>
 {accounts.map((a) => (
 <option key={a.id} value={a.id}>
 {a.code} — {a.name}
 </option>
 ))}
 </select>
 </label>
 <label className="flex items-end gap-2 pb-2">
 <input type="checkbox" checked={isPostable} onChange={(e) => setIsPostable(e.target.checked)} />
 <span className="text-2xs font-bold text-slate-700">قابلِ سندزنی باشد (حسابِ برگ)</span>
 </label>
 <div className="flex items-end">
 <Button variant="primary" loading={pending} onClick={submit}>
 افزودن حساب
 </Button>
 </div>
 </div>
 <div className="mt-3">
 <ErrorBox text={error} />
 </div>
 </Card>

 <Card
 title={`کدینگ حساب‌ها (${faNum(accounts.length)})`}
 action={
 <div className="flex flex-wrap items-center gap-2">
 <input
 className="w-40 rounded-lg border border-slate-300 p-1.5 text-xs"
 placeholder="جست‌وجوی کد/نام"
 value={query}
 onChange={(e) => setQuery(e.target.value)}
 />
 <select
 className="rounded-lg border border-slate-300 bg-white p-1.5 text-xs"
 value={typeFilter}
 onChange={(e) => setTypeFilter(e.target.value)}
 >
 <option value="">همهٔ انواع</option>
 {ACCOUNT_TYPES.map((t) => (
 <option key={t} value={t}>
 {ACCOUNT_TYPE_FA[t]}
 </option>
 ))}
 </select>
 </div>
 }
 >
 <div className="rt-wrap">
 <table className="dt-head rt rt--scroll w-full text-xs">
 <caption className="sr-only">فهرست حساب‌های دفتر کل</caption>
 <thead>
 <tr className="bg-slate-50 text-slate-600 shadow-[inset_0_-1px_0_#e2e8f0]">
 <th scope="col" className="px-2 py-2 text-right">کد</th>
 <th scope="col" className="px-2 py-2 text-right">نام</th>
 <th scope="col" className="px-2 py-2 text-right">نوع</th>
 <th scope="col" className="px-2 py-2 text-right">طرف</th>
 <th scope="col" className="px-2 py-2 text-right">والد</th>
 <th scope="col" className="px-2 py-2 text-center">قابلِ سند</th>
 <th scope="col" className="px-2 py-2 text-center">فعال</th>
 </tr>
 </thead>
 <tbody>
 {!visible.length ? (
 <EmptyRow colSpan={7} text="حسابی با این فیلتر پیدا نشد." />
 ) : (
 visible.map((a) => {
 const parent = a.parentId ? byId.get(a.parentId) : null;
 return (
 <tr key={a.id} className="border-t border-slate-100">
 <th scope="row" className="min-h-[36px] px-2 py-1.5 font-mono font-normal">{faNum(a.code)}</th>
 <td className="min-h-[36px] px-2 py-1.5 font-bold text-slate-800">
 <span style={{ paddingInlineStart: `${Math.max(0, a.level - 1) * 10}px` }}>{a.name}</span>
 </td>
 <td className="min-h-[36px] px-2 py-1.5">{ACCOUNT_TYPE_FA[a.type] ?? a.type}</td>
 <td className="min-h-[36px] px-2 py-1.5">{SIDE_FA[a.normalSide] ?? a.normalSide}</td>
 <td className="min-h-[36px] px-2 py-1.5 text-slate-500">{parent ? `${faNum(parent.code)} — ${parent.name}` : '—'}</td>
 <td className="min-h-[36px] px-2 py-1.5 text-center">
 <button
 type="button"
 disabled={pending && busy === `${a.id}:isPostable`}
 onClick={() => toggle(a, 'isPostable')}
 className={`rounded-md px-2 py-0.5 text-3xs font-bold ${
 a.isPostable ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
 }`}
 >
 {a.isPostable ? 'قابلِ سند' : 'تجمیعی'}
 </button>
 </td>
 <td className="min-h-[36px] px-2 py-1.5 text-center">
 <button
 type="button"
 disabled={pending && busy === `${a.id}:isActive`}
 onClick={() => toggle(a, 'isActive')}
 className={`rounded-md px-2 py-0.5 text-3xs font-bold ${
 a.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
 }`}
 >
 {a.isActive ? 'فعال' : 'غیرفعال'}
 </button>
 </td>
 </tr>
 );
 })
 )}
 </tbody>
 </table>
 </div>
 <p className="mt-2 text-3xs text-slate-500">
 حساب‌های پیش‌فرض در اولین بازدیدِ این صفحه ساخته می‌شوند؛ حذف نمی‌شوند تا سوابقِ اسناد پابرجا بماند — فقط
 می‌توانید غیرفعالشان کنید.
 </p>
 </Card>
 </div>
 );
}
