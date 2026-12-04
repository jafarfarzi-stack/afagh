import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/auth';
import { assertCsrf } from '@/lib/security';
import { db } from '@/db';
import { z } from 'zod';
import { academic_terms, teaching_term_rates } from '@/db/schema';
import { and, eq, isNull, or } from 'drizzle-orm';
import { getCurrentUniversity } from '@/lib/university-scope';

/**
 * نرخ ساعتی حق‌التدریس هر ترم (مهاجرت ۰۱۵۴).
 * سیاست: نرخ هر ترم مستقل و فقط بر اساس رتبه + پایه؛ مبلغ = ساعت واقعی × نرخ ساعتی.
 */

const termRateSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  academicRank: z.string().trim().min(1).max(50),
  academicBase: z.string().trim().max(20).nullable().optional(),
  hourlyRate: z.coerce.number().min(1).max(999999999999),
});

async function currentTermId(): Promise<number | null> {
  const rows = await db.select({ id: academic_terms.id })
    .from(academic_terms)
    .where(eq(academic_terms.isCurrent, 1))
    .limit(1);
  return rows[0]?.id ?? null;
}

export async function GET() {
  try {
    await requireRole(['ADMIN', 'EDU_EXPERT', 'VICE_EDU', 'FINANCE_EXPERT', 'FINANCE']);
    const uni = await getCurrentUniversity().catch(() => null);
    const termId = await currentTermId();
    if (!termId) return NextResponse.json({ ok: true, termId: null, termRates: [] });
    const rows = await db
      .select()
      .from(teaching_term_rates)
      .where(and(
        eq(teaching_term_rates.termId, termId),
        uni ? or(eq(teaching_term_rates.universityId, uni.id), isNull(teaching_term_rates.universityId)) : undefined,
      ))
      .orderBy(teaching_term_rates.id);
    return NextResponse.json({ ok: true, termId, termRates: rows });
  } catch (err) {
    console.error('[api] payroll/term-rates GET failed:', err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false, error: 'خطای ناشناخته' }, { status: 401 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const csrf = assertCsrf(req);
    if (csrf) return csrf;
    await requireRole(['ADMIN', 'EDU_EXPERT', 'FINANCE_EXPERT', 'FINANCE']);
    const uni = await getCurrentUniversity().catch(() => null);
    if (!uni) return NextResponse.json({ ok: false, error: 'دانشگاه فعال نامشخص است.' }, { status: 400 });
    const termId = await currentTermId();
    if (!termId) return NextResponse.json({ ok: false, error: 'ترم جاری مشخص نیست.' }, { status: 400 });

    const body = await req.json().catch(() => null);
    const parsed = termRateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? 'داده نامعتبر است.' }, { status: 400 });
    }
    const v = parsed.data;
    const base = v.academicBase == null || String(v.academicBase).trim() === ''
      ? null
      : String(v.academicBase).trim();

    if (v.id) {
      const [own] = await db.select({ universityId: teaching_term_rates.universityId })
        .from(teaching_term_rates).where(eq(teaching_term_rates.id, v.id)).limit(1);
      if (!own) return NextResponse.json({ ok: false, error: 'نرخ ترمی یافت نشد.' }, { status: 404 });
      if (own.universityId !== null && own.universityId !== uni.id) {
        return NextResponse.json({ ok: false, error: 'نرخ ترمی متعلق به دانشگاه دیگری است.' }, { status: 403 });
      }
      await db.update(teaching_term_rates).set({
        academicRank: v.academicRank,
        academicBase: base,
        hourlyRate: String(Math.round(v.hourlyRate)),
        updatedAt: new Date(),
      }).where(and(
        eq(teaching_term_rates.id, v.id),
        or(eq(teaching_term_rates.universityId, uni.id), isNull(teaching_term_rates.universityId)),
      ));
      return NextResponse.json({ ok: true, id: v.id });
    }

    const [row] = await db.insert(teaching_term_rates).values({
      termId,
      staffId: null,
      academicRank: v.academicRank,
      academicBase: base,
      hourlyRate: String(Math.round(v.hourlyRate)),
      universityId: uni.id,
    }).returning({ id: teaching_term_rates.id });
    return NextResponse.json({ ok: true, id: row?.id ?? null });
  } catch (err) {
    console.error('[api] payroll/term-rates POST failed:', err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false, error: 'خطای ناشناخته' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const csrf = assertCsrf(req);
    if (csrf) return csrf;
    await requireRole(['ADMIN', 'EDU_EXPERT', 'FINANCE_EXPERT', 'FINANCE']);
    const uni = await getCurrentUniversity().catch(() => null);
    if (!uni) return NextResponse.json({ ok: false, error: 'دانشگاه فعال نامشخص است.' }, { status: 400 });
    const id = Number(new URL(req.url).searchParams.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ ok: false, error: 'invalid_id' }, { status: 400 });
    }
    const [own] = await db.select({ universityId: teaching_term_rates.universityId })
      .from(teaching_term_rates).where(eq(teaching_term_rates.id, id)).limit(1);
    if (!own) return NextResponse.json({ ok: false, error: 'نرخ ترمی یافت نشد.' }, { status: 404 });
    if (own.universityId !== null && own.universityId !== uni.id) {
      return NextResponse.json({ ok: false, error: 'نرخ ترمی متعلق به دانشگاه دیگری است.' }, { status: 403 });
    }
    await db.delete(teaching_term_rates).where(and(
      eq(teaching_term_rates.id, id),
      or(eq(teaching_term_rates.universityId, uni.id), isNull(teaching_term_rates.universityId)),
    ));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[api] payroll/term-rates DELETE failed:', err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false, error: 'خطای ناشناخته' }, { status: 500 });
  }
}
