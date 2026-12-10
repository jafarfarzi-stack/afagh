import 'server-only';

import { NextResponse } from 'next/server';
import { createLogger } from '@/lib/logger';

/**
 * ══════════════════════════════════════════════════════════════════════
 *  ابزار‌های مشترکِ مسیر‌های پرداخت آنلاین (start / callback / status)
 * ══════════════════════════════════════════════════════════════════════
 */

/** لاگ ساختاریافتهٔ مسیر‌های پرداخت — لاگرِ پروژه PII/کلید را خودش ماسک می‌کند. */
export const paymentLog = createLogger({ mod: 'api.payment' });

/** خطای کنترل‌جریانِ Next (redirect) — خطای واقعی نیست و نباید لاگ شود. */
export function isNextRedirect(e: unknown): boolean {
  const digest = (e as { digest?: unknown } | null)?.digest;
  return typeof digest === 'string' && digest.startsWith('NEXT_REDIRECT');
}

/** پاسخِ خطای فارسی — همیشه با `ok:false` و پیامِ قابل‌نمایش به دانشجو. */
export function fail(message: string, status = 400): NextResponse {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/** ماسکِ شمارهٔ کارت (۶ رقم اول + ۴ رقم آخر) — همان الگوی `pos-actions.ts`. */
export function maskPan(pan: string | null | undefined): string | null {
  if (!pan) return null;
  const digits = String(pan).replace(/\D/g, '');
  if (digits.length < 10) return '****';
  return `${digits.slice(0, 6)}******${digits.slice(-4)}`;
}

/** ارقام فارسی/عربی → انگلیسی (برای نرمال‌سازی ورودیِ موبایل). */
export function toEnDigits(input: string): string {
  return input
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

/** پیامِ استانداردِ خطای داخلی — پیامِ خامِ دیتابیس هرگز به کلاینت نمی‌رود. */
export function internalErrorMessage(what: string): string {
  return `${what} ممکن نشد؛ لطفاً چند لحظه بعد دوباره تلاش کنید.`;
}
