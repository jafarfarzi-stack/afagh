import { API_V1_VERSION } from '@/lib/api-v1/openapi';
import { withHttpMetrics } from '@/lib/metrics';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** سلامت سبک API نسخهٔ ۱ (بدون DB — بررسی عمیق زیرساخت‌ها در /api/health). */
export const GET = withHttpMetrics('/api/v1/health', async () => {
  return Response.json({
    ok: true,
    api: 'v1',
    version: API_V1_VERSION,
    build: process.env.NEXT_PUBLIC_BUILD_ID ?? 'dev',
    time: new Date().toISOString(),
  }, { headers: { 'Cache-Control': 'no-store' } });
});
