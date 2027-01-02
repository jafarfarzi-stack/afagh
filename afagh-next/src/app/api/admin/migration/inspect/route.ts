import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { parseTabular } from '@/lib/migration/tabular';
import { readUpload, requireMigrationAdmin } from '@/lib/migration/http';
import { assertSameOrigin } from '@/lib/security';
import { inspectTables } from '@/lib/migration/fields';
import { createLogger, requestId } from '@/lib/logger';
import { parseFormData } from '@/lib/api-validation';

export const dynamic = 'force-dynamic';

const InspectForm = z.object({
  kind: z.string().max(40).default(''),
});

/**
 * گام ۱ جادوگر آپلود: «فایل را بررسی کن و بگو چه فهمیدی».
 * چیزی در دیتابیس نوشته نمی‌شود؛ فقط شیت‌ها، سرستون‌ها، حدسِ نگاشت ستون‌ها و
 * چند سطر نمونه برگردانده می‌شود تا کاربر پیش از واردسازی، نگاشت را اصلاح کند.
 */
export async function POST(req: NextRequest) {
  const _csrf = assertSameOrigin(req);
  if (_csrf) return _csrf;
  const auth = await requireMigrationAdmin();
  if ('res' in auth) return auth.res;

  const rid = requestId(req);
  const log = createLogger({ rid, route: 'migration.inspect', userId: auth.user.id });

  const parsed = await parseFormData(req, InspectForm, { message: 'فیلدهای فرم بررسی نامعتبر است.' });
  if (!parsed.ok) return parsed.response;
  const form = parsed.form;
  const kind = parsed.data.kind;
  const file = form.get('file') as File | null;
  if (!file) return NextResponse.json({ error: 'فایلی ارسال نشد.' }, { status: 400 });

  try {
    const buf = await readUpload(file);
    const tables = parseTabular(file.name, buf);
    if (!tables.length) return NextResponse.json({ error: 'در فایل هیچ جدولی پیدا نشد.' }, { status: 400 });

    const result = inspectTables(kind, tables);
    log.info('inspect', { kind, sheets: tables.length, fileName: file.name });
    return NextResponse.json({ fileName: file.name, ...result }, { headers: { 'x-request-id': rid } });
  } catch (e) {
    log.error('inspect_failed', { kind, err: e });
    // 🔒 پیام خام به کلاینت برنمی‌گردد — فقط لاگ سرور.
    console.error('[api] migration/inspect failed:', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'خطا در خواندن فایل' }, { status: 400 });
  }
}
