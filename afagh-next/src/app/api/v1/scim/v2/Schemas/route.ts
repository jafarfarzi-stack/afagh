import { SCIM_CONTENT_TYPE, buildScimSchemas } from '@/lib/api-v1/standards';

export const dynamic = 'force-dynamic';

/** SCIM 2.0 Schemas — RFC 7643 §8.7 (سند کشف ایستا). */
export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  return new Response(JSON.stringify(buildScimSchemas(origin)), {
    status: 200,
    headers: { 'content-type': SCIM_CONTENT_TYPE, 'Cache-Control': 'public, max-age=300' },
  });
}
