import { SCIM_CONTENT_TYPE, buildScimServiceProviderConfig } from '@/lib/api-v1/standards';

export const dynamic = 'force-dynamic';

/** SCIM 2.0 ServiceProviderConfig — RFC 7643 §8.5 (سند کشف ایستا). */
export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  return new Response(JSON.stringify(buildScimServiceProviderConfig(origin)), {
    status: 200,
    headers: { 'content-type': SCIM_CONTENT_TYPE, 'Cache-Control': 'public, max-age=300' },
  });
}
