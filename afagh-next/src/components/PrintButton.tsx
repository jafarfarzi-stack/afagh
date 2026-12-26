'use client';

import { useState } from 'react';
import PrintStudio from '@/components/print/PrintStudio';

/**
 * دکمهٔ چاپ عمومی — استودیو چاپ را با پیش‌نمایش ناحیهٔ `.print-area` صفحه باز می‌کند؛
 * اگر ناحیهٔ چاپی نبود مستقیم چاپ مرورگر. چاپ واقعی همان قواعد `@media print`
 * صفحه است (استودیو `print:hidden` است).
 */
export default function PrintButton({
  orientation = 'portrait',
  label = 'چاپ / ذخیره PDF',
  className,
}: {
  orientation?: 'landscape' | 'portrait';
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const handleClick = () => {
    if (typeof document !== 'undefined' && document.querySelector('.print-area')) setOpen(true);
    else window.print();
  };
  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          className ??
          'inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-slate-900 print:hidden'
        }
      >
        <span><span aria-hidden="true">🖨️</span></span>
        <span>{label}</span>
      </button>
      <PrintStudio open={open} onClose={() => setOpen(false)} title={label} orientation={orientation} cloneSelector=".print-area" />
    </>
  );
}
