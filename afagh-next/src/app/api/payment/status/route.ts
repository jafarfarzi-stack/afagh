import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '@/db';
import { payment_transactions, students } from '@/db/schema';
import { getSessionUser, requireRole, type SessionUser } from '@/lib/auth';
import { fail, isNextRedirect, paymentLog } from '../_lib/core';

export const dynamic = 'force-dynamic';

/**
 * ══════════════════════════════════════════════════════════════════════
 *  GET /api/payment/status?ref=<id> — وضعیتِ تراکنشِ پرداخت
 * ══════════════════════════════════════════════════════════════════════
 *
 *  خروجی: { ok: true, status, amount, gatewayStatus, createdAt }
 *           یا { ok: false, error: '<پیام فارسی>' }
 *
 *  🔒 فقط صاحبِ تراکنش: ردیف با `studentId` خودِ کاربر خوانده می‌شود، پس
 *     شمارهٔ تراکنشِ دیگری قابل استعلام نیست.
 */

/** گاردِ نشستِ دانشجو — فقط دانشجوی واردشده. */
async function guardStudent(): Promise<SessionUser | null> {
  const session = await getSessionUser();
  if (!session) return null;
  try {
    return await requireRole(['STUDENT']);
  } catch (e) {
    if (!isNextRedirect(e)) {
      paymentLog.warn('payment_status_guard_failed', { error: String((e as Error)?.message ?? e) });
    }
    return null;
  }
}

export async function GET(req: NextRequest) {
  const user = await guardStudent();
  if (!user) {
    const session = await getSessionUser();
    return session
      ? fail('این بخش فقط برای دانشجویان در دسترس است.', 403)
      : fail('برای مشاهدهٔ وضعیت پرداخت باید وارد سامانه شوید.', 401);
  }

  const url = new URL(req.url);
  const ref = Number(url.searchParams.get('ref') ?? 0);
  if (!Number.isSafeInteger(ref) || ref <= 0) {
    return fail('شناسهٔ تراکنش نامعتبر است.', 400);
  }

  let myStudentIds: number[] = [];
  try {
    const rows = await db
      .select({ id: students.id })
      .from(students)
      .where(eq(students.userId, user.id));
    myStudentIds = rows.map((r) => r.id);
  } catch (e) {
    paymentLog.error('payment_status_student_lookup_failed', { error: String((e as Error)?.message ?? e) });
    return fail('خواندن پروندهٔ دانشجویی ممکن نشد؛ لطفاً کمی بعد دوباره تلاش کنید.', 500);
  }
  if (!myStudentIds.length) {
    return fail('پروندهٔ دانشجویی برای این حساب یافت نشد.', 404);
  }

  try {
    const [row] = await db
      .select({
        id: payment_transactions.id,
        status: payment_transactions.status,
        amount: payment_transactions.amount,
        gatewayStatus: payment_transactions.gatewayStatus,
        createdAt: payment_transactions.createdAt,
      })
      .from(payment_transactions)
      .where(
        and(
          eq(payment_transactions.id, ref),
          inArray(payment_transactions.studentId, myStudentIds),
        ),
      )
      .limit(1);

    if (!row) return fail('تراکنش یافت نشد.', 404);

    return NextResponse.json({
      ok: true,
      status: row.status,
      amount: Number(row.amount),
      gatewayStatus: row.gatewayStatus ?? null,
      createdAt: row.createdAt,
    });
  } catch (e) {
    paymentLog.error('payment_status_failed', { ref, error: String((e as Error)?.message ?? e) });
    return fail('خواندن وضعیت تراکنش ممکن نشد؛ لطفاً کمی بعد دوباره تلاش کنید.', 500);
  }
}
