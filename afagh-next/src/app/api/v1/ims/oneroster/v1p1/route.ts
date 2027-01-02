import { buildOneRosterDiscovery } from '@/lib/api-v1/standards';

export const dynamic = 'force-dynamic';

/** کشف OneRoster 1.1 در پیشوند رسمی /api/v1/ims/oneroster/v1p1. */
export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  return Response.json(buildOneRosterDiscovery(origin), {
    headers: { 'Cache-Control': 'public, max-age=300' },
  });
}
