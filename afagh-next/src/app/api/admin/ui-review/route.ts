import { NextRequest, NextResponse } from 'next/server';
import { desc, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { ui_review_comments, users } from '@/db/schema';
import { getSessionUser } from '@/lib/auth';
import { assertCsrf } from '@/lib/security';
import { getCurrentUniversity } from '@/lib/university-scope';
import { appendAudit } from '@/lib/audit';

export const dynamic = 'force-dynamic';

/**
 * ══════════════════════════════════════════════════════════════════════
 *  کامنتگذاری بازبینی رابط کاربری روی سایت زنده (ReviewOverlay)
 *  🔒 فقط نقش ADMIN — هم خواندن و هم نوشتن. CSRF با assertCsrf.
 *  هیچ دادهٔ محرمانهای ذخیره نمیشود: فقط آدرس صفحه، سلکتور المان، متن کامنت.
 * ══════════════════════════════════════════════════════════════════════
 */
async function guard(req: NextRequest): Promise<NextResponse | null> {
  const csrf = assertCsrf(req);
  if (csrf) return csrf;
  const user = await getSessionUser().catch(() => null);
  if (!user || !user.roles.includes('ADMIN')) {
    return NextResponse.json({ error: 'فقط مدیر سیستم میتواند از حالت بازبینی استفاده کند.' }, { status: 403 });
  }
  return null;
}

function cls(v: unknown, max: number): string {
  return String(v ?? '').trim().slice(0, max);
}

export async function GET(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  const status = new URL(req.url).searchParams.get('status') || 'OPEN';
  try {
    const rows = await db
      .select({
        id: ui_review_comments.id,
        pageUrl: ui_review_comments.pageUrl,
        selector: ui_review_comments.selector,
        elementText: ui_review_comments.elementText,
        comment: ui_review_comments.comment,
        status: ui_review_comments.status,
        createdAt: ui_review_comments.createdAt,
        authorName: sql<string | null>`trim(coalesce(${users.firstName}, '') || ' ' || coalesce(${users.lastName}, ''))`,
      })
      .from(ui_review_comments)
      .leftJoin(users, eq(users.id, ui_review_comments.authorUserId))
      .where(status === 'ALL' ? undefined : eq(ui_review_comments.status, status))
      .orderBy(desc(ui_review_comments.id))
      .limit(200);
    return NextResponse.json({
      comments: rows.map((r) => ({ ...r, createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : r.createdAt })),
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'خطا در خواندن کامنتها' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'بدنهٔ نامعتبر' }, { status: 400 }); }
  const comment = cls(body?.comment, 2000);
  const pageUrl = cls(body?.pageUrl, 600);
  const selector = cls(body?.selector, 600);
  const elementText = cls(body?.elementText, 300);
  if (comment.length < 2 || !pageUrl.startsWith('/') || !selector) {
    return NextResponse.json({ error: 'کامنت، آدرس صفحه و المان هدف الزامیاند.' }, { status: 400 });
  }
  const user = await getSessionUser();
  const uni = await getCurrentUniversity().catch(() => null);
  try {
    const [row] = await db.transaction(async (tx) => {
      const inserted = await tx.insert(ui_review_comments).values({
        pageUrl,
        selector,
        elementText: elementText || null,
        comment,
        authorUserId: user?.id ?? null,
        universityId: uni?.id ?? null,
      }).returning({ id: ui_review_comments.id });
      await appendAudit(tx, {
        actorUserId: user?.id ?? null,
        action: 'UI_REVIEW_COMMENT_CREATED',
        entityType: 'ui_review_comments',
        entityId: inserted[0].id,
        details: JSON.stringify({ pageUrl, comment: comment.slice(0, 200) }),
      });
      return inserted;
    });
    return NextResponse.json({ ok: true, id: row?.id });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'خطا در ثبت کامنت' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const denied = await guard(req);
  if (denied) return denied;
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'بدنهٔ نامعتبر' }, { status: 400 }); }
  const id = Number(body?.id);
  const status = String(body?.status ?? '');
  if (!Number.isInteger(id) || id <= 0 || !['OPEN', 'FIXED', 'DISMISSED'].includes(status)) {
    return NextResponse.json({ error: 'شناسه یا وضعیت نامعتبر است.' }, { status: 400 });
  }
  const user = await getSessionUser();
  try {
    const [row] = await db.transaction(async (tx) => {
      const updated = await tx.update(ui_review_comments)
        .set({ status, resolvedAt: status === 'OPEN' ? null : new Date(), resolutionNote: cls(body?.resolutionNote, 500) || null })
        .where(eq(ui_review_comments.id, id))
        .returning({ id: ui_review_comments.id });
      await appendAudit(tx, {
        actorUserId: user?.id ?? null,
        action: 'UI_REVIEW_COMMENT_STATUS',
        entityType: 'ui_review_comments',
        entityId: id,
        details: JSON.stringify({ status }),
      });
      return updated;
    });
    if (!row) return NextResponse.json({ error: 'کامنت یافت نشد.' }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'خطا در بهروزرسانی کامنت' }, { status: 500 });
  }
}
