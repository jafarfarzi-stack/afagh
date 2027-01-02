import { API_V1_VERSION } from '@/lib/api-v1/openapi';
import { ONEROSTER_BASE_PATH, ONEROSTER_VERSION, SCIM_BASE_PATH } from '@/lib/api-v1/standards';
import { withHttpMetrics } from '@/lib/metrics';

export const dynamic = 'force-dynamic';

/** نمایهٔ API نسخهٔ ۱: نشانی سند OpenAPI، استانداردها و نقاط کشف. عمومی و بدون دادهٔ شخصی. */
export const GET = withHttpMetrics('/api/v1', async () => {
  return Response.json({
    ok: true,
    name: 'Afagh ERP Public API',
    version: API_V1_VERSION,
    basePath: '/api/v1',
    openapi: '/api/openapi.json',
    standards: {
      oneroster: { version: ONEROSTER_VERSION, discovery: ONEROSTER_BASE_PATH },
      scim: { version: '2.0', discovery: `${SCIM_BASE_PATH}/ServiceProviderConfig` },
    },
    endpoints: [
      { method: 'GET', path: '/api/v1/health', description: 'سلامت سرویس' },
      { method: 'GET', path: ONEROSTER_BASE_PATH, description: 'کشف OneRoster 1.1' },
      { method: 'GET', path: `${SCIM_BASE_PATH}/ServiceProviderConfig`, description: 'SCIM ServiceProviderConfig' },
      { method: 'GET', path: `${SCIM_BASE_PATH}/ResourceTypes`, description: 'SCIM ResourceTypes' },
      { method: 'GET', path: `${SCIM_BASE_PATH}/Schemas`, description: 'SCIM Schemas' },
    ],
  }, { headers: { 'Cache-Control': 'public, max-age=300' } });
});
