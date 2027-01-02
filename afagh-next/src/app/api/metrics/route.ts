import { isMetricsAuthorized, renderMetrics } from '@/lib/metrics';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * متریک‌های Prometheus (متن exposition 0.0.4).
 *
 * دسترسی (اقدام ۷ موج ۲ — fail-closed):
 *   • اگر METRICS_TOKEN تنظیم باشد: فقط `Authorization: Bearer <token>` درست.
 *   • اگر تنظیم نباشد: در production بسته است (۴۰۴)؛ در توسعه باز.
 */
export async function GET(req: Request) {
  if (!isMetricsAuthorized(req.headers)) {
    return Response.json({ ok: false, error: 'دسترسی به متریک‌ها مجاز نیست.' }, { status: 404 });
  }
  return new Response(renderMetrics(), {
    status: 200,
    headers: {
      'content-type': 'text/plain; version=0.0.4; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}
