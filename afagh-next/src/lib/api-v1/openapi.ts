// ════════════════════════════════════════════════════════════════════════
//  توصیف OpenAPI 3.1 لایهٔ API نسخه‌بندی‌شدهٔ /v1 (اقدام ۳ موج ۲ — فاز ۱)
//
//  چرا وجود دارد:
//    ممیزی: هیچ سند ماشین‌خوانی برای API عمومی وجود نداشت. این ماژول سند
//    OpenAPI را **از یک منبع واحد** می‌سازد تا مسیر /api/openapi.json و گارد
//    CI (تست اعتبار + پوشش مسیرها) هر دو از آن بخوانند. افزودن مسیر تازه به
//    src/app/api/v1 بدون ثبت در این سند، تست را می‌شکند.
// ════════════════════════════════════════════════════════════════════════
import {
  ONEROSTER_BASE_PATH,
  ONEROSTER_VERSION,
  SCIM_BASE_PATH,
} from './standards';

export const API_V1_VERSION = '1.0.0';
export const OPENAPI_VERSION = '3.1.0';

const jsonContent = (schemaRef: string) => ({
  'application/json': { schema: { $ref: schemaRef } },
});

export function buildOpenApiDocument() {
  return {
    openapi: OPENAPI_VERSION,
    info: {
      title: 'Afagh ERP Public API',
      version: API_V1_VERSION,
      description:
        'لایهٔ API نسخه‌بندی‌شدهٔ آفاق (/api/v1). احراز هویت با توکن tenant در سرآیند Authorization: Bearer؛ ' +
        'درخواست‌های جهتیابنده می‌توانند سرآیند Idempotency-Key بفرستند تا تکرار امن باشد.',
    },
    servers: [{ url: '/', description: 'همین میزبان' }],
    tags: [
      { name: 'meta', description: 'کشف سرویس و نسخه' },
      { name: 'health', description: 'سلامت سرویس' },
      { name: 'oneroster', description: 'OneRoster 1.1' },
      { name: 'scim', description: 'SCIM 2.0 (RFC 7643/7644)' },
    ],
    paths: {
      '/api/openapi.json': {
        get: {
          operationId: 'getOpenApiDocument',
          tags: ['meta'],
          summary: 'سند OpenAPI همین API',
          responses: {
            '200': { description: 'سند OpenAPI 3.1', content: jsonContent('#/components/schemas/OpenApiDocument') },
          },
        },
      },
      '/api/v1': {
        get: {
          operationId: 'getApiIndex',
          tags: ['meta'],
          summary: 'نمایهٔ API نسخهٔ ۱',
          responses: {
            '200': { description: 'فهرست نشانی‌ها و استانداردها', content: jsonContent('#/components/schemas/ApiIndex') },
          },
        },
      },
      '/api/v1/health': {
        get: {
          operationId: 'getV1Health',
          tags: ['health'],
          summary: 'سلامت سرویس API نسخهٔ ۱',
          responses: {
            '200': { description: 'وضعیت زنده‌بودن', content: jsonContent('#/components/schemas/Health') },
          },
        },
      },
      [ONEROSTER_BASE_PATH]: {
        get: {
          operationId: 'getOneRosterDiscovery',
          tags: ['oneroster'],
          summary: `کشف سرویس OneRoster ${ONEROSTER_VERSION}`,
          responses: {
            '200': { description: 'نقشهٔ منابع و احراز هویت', content: jsonContent('#/components/schemas/OneRosterDiscovery') },
          },
        },
      },
      [`${SCIM_BASE_PATH}/ServiceProviderConfig`]: {
        get: {
          operationId: 'getScimServiceProviderConfig',
          tags: ['scim'],
          summary: 'SCIM 2.0 ServiceProviderConfig (RFC 7643 §8.5)',
          responses: {
            '200': { description: 'قابلیت‌های سرویس SCIM', content: jsonContent('#/components/schemas/ScimObject') },
          },
        },
      },
      [`${SCIM_BASE_PATH}/ResourceTypes`]: {
        get: {
          operationId: 'getScimResourceTypes',
          tags: ['scim'],
          summary: 'SCIM 2.0 ResourceTypes (RFC 7643 §8.6)',
          responses: {
            '200': { description: 'فهرست ResourceTypeها', content: jsonContent('#/components/schemas/ScimListResponse') },
          },
        },
      },
      [`${SCIM_BASE_PATH}/Schemas`]: {
        get: {
          operationId: 'getScimSchemas',
          tags: ['scim'],
          summary: 'SCIM 2.0 Schemas (RFC 7643 §8.7)',
          responses: {
            '200': { description: 'فهرست طرح‌واره‌های هسته', content: jsonContent('#/components/schemas/ScimListResponse') },
          },
        },
      },
    },
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'توکن tenant (هر توکن قفل یک دانشگاه).',
        },
      },
      parameters: {
        IdempotencyKey: {
          name: 'Idempotency-Key',
          in: 'header',
          required: false,
          schema: { type: 'string', minLength: 8, maxLength: 255, pattern: '^[A-Za-z0-9._:-]+$' },
          description: 'کلید تکرار امن برای درخواست‌های جهتیابنده؛ همان کلید + همان محتوا ⇒ بازپخش پاسخ.',
        },
      },
      schemas: {
        Error: {
          type: 'object',
          required: ['ok', 'code', 'error'],
          properties: {
            ok: { type: 'boolean', const: false },
            code: { type: 'string', examples: ['INVALID_IDEMPOTENCY_KEY', 'IDEMPOTENCY_CONFLICT'] },
            error: { type: 'string' },
          },
        },
        OpenApiDocument: { type: 'object', description: 'سند OpenAPI 3.1' },
        ApiIndex: {
          type: 'object',
          properties: {
            ok: { type: 'boolean' },
            name: { type: 'string' },
            version: { type: 'string' },
            basePath: { type: 'string' },
            openapi: { type: 'string' },
            standards: { type: 'object' },
            endpoints: { type: 'array', items: { type: 'object' } },
          },
        },
        Health: {
          type: 'object',
          properties: {
            ok: { type: 'boolean' },
            api: { type: 'string' },
            version: { type: 'string' },
            build: { type: 'string' },
            time: { type: 'string', format: 'date-time' },
          },
        },
        OneRosterDiscovery: {
          type: 'object',
          properties: {
            ok: { type: 'boolean' },
            standard: { type: 'string' },
            version: { type: 'string' },
            restBaseUrl: { type: 'string' },
            resources: { type: 'object' },
          },
        },
        ScimObject: { type: 'object', properties: { schemas: { type: 'array', items: { type: 'string' } } } },
        ScimListResponse: {
          type: 'object',
          properties: {
            schemas: { type: 'array', items: { type: 'string' } },
            totalResults: { type: 'integer' },
            Resources: { type: 'array', items: { type: 'object' } },
          },
        },
      },
    },
  };
}
