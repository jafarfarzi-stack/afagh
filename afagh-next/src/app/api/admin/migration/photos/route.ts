import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { importPhotoArchive, type PhotoScope } from '@/lib/migration/photos';
import { MAX_ARCHIVE_BYTES, readUpload, requireMigrationAdmin } from '@/lib/migration/http';
import { assertSameOrigin } from '@/lib/security';
import { parseFormData } from '@/lib/api-validation';

export const dynamic = 'force-dynamic';

const SCOPES: PhotoScope[] = ['all', 'professor', 'student', 'staff'];

const PhotosForm = z.object({
  scope: z.string().max(20).default('all'),
  commit: z.string().max(4).default('0'),
});

/** واردسازی دسته‌ای عکس افراد از آرشیو ZIP (تحلیل اولیه یا ثبت نهایی) */
export async function POST(req: NextRequest) {
  const _csrf = assertSameOrigin(req);
  if (_csrf) return _csrf;
  const auth = await requireMigrationAdmin();
  if ('res' in auth) return auth.res;

  const parsed = await parseFormData(req, PhotosForm, { message: 'فیلدهای فرم واردسازی عکس نامعتبر است.' });
  if (!parsed.ok) return parsed.response;
  const form = parsed.form;
  const file = form.get('file') as File | null;
  const scopeRaw = parsed.data.scope as PhotoScope;
  const scope = SCOPES.includes(scopeRaw) ? scopeRaw : 'all';
  const commit = parsed.data.commit === '1';
  if (!file) return NextResponse.json({ error: 'فایلی ارسال نشد' }, { status: 400 });
  if (!/\.zip$/i.test(file.name)) {
    return NextResponse.json({ error: 'فقط آرشیو ZIP پذیرفته می‌شود (RAR و 7z پشتیبانی نمی‌شوند).' }, { status: 400 });
  }

  try {
    const buf = await readUpload(file, MAX_ARCHIVE_BYTES);
    const report = await importPhotoArchive(buf, file.name, scope, commit);
    return NextResponse.json(report);
  } catch (e) {
    // 🔒 پیام خام به کلاینت برنمی‌گردد — فقط لاگ سرور.
    console.error('[api] migration/photos failed:', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'خطای واردسازی عکس‌ها؛ جزئیات در لاگ سرور ثبت شد.' }, { status: 500 });
  }
}
