import { SCIM_CONTENT_TYPE, buildScimResourceTypes } from '@/lib/api-v1/standards';

export const dynamic = 'force-dynamic';

/** SCIM 2.0 ResourceTypes — RFC 7643 §8.6 (سند کشف ایستا). */
export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  return new Response(JSON.stringify(buildScimResourceTypes(origin)), {
    status: 200,
    headers: { 'content-type': SCIM_CONTENT_TYPE, 'Cache-Control': 'public, max-age=300' },
  });
}
