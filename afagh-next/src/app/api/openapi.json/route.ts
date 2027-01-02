import { buildOpenApiDocument } from '@/lib/api-v1/openapi';

export const dynamic = 'force-dynamic';

/** سند OpenAPI 3.1 لایهٔ /v1 — منبع واحد: src/lib/api-v1/openapi.ts */
export async function GET() {
  return Response.json(buildOpenApiDocument(), {
    headers: { 'Cache-Control': 'public, max-age=300' },
  });
}
