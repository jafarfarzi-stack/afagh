// ════════════════════════════════════════════════════════════════════════
//  نقاط کشف استانداردهای هم‌کنش‌پذیری (اقدام ۳ موج ۲ — فاز ۱)
//
//  SCIM 2.0 (RFC 7643/7644): سه سند کشف ایستا و بدون DB —
//    ServiceProviderConfig، ResourceTypes، Schemas.
//  OneRoster 1.1: سند معرفی/کشف سرویس (پیشوند مسیر رسمی
//    /api/v1/ims/oneroster/v1p1).
//
//  این اسناد دادهٔ شخصی برنمی‌گردانند و احراز هویت لازم ندارند؛ فقط
//  قابلیت‌ها و نشانی‌ها را اعلام می‌کنند. مسیرهای دادهٔ واقعی (Users/Groups/
//  enrollments) در فاز بعد و روی لایهٔ withUserRls/توکن tenant ساخته می‌شوند.
// ════════════════════════════════════════════════════════════════════════

export const SCIM_CONTENT_TYPE = 'application/scim+json; charset=utf-8';
export const SCIM_SCHEMA_CORE = 'urn:ietf:params:scim:schemas:core:2.0';
export const SCIM_SCHEMA_SERVICE_PROVIDER_CONFIG = `${SCIM_SCHEMA_CORE}:ServiceProviderConfig`;
export const SCIM_SCHEMA_RESOURCE_TYPE = `${SCIM_SCHEMA_CORE}:ResourceType`;
export const SCIM_SCHEMA_SCHEMA = `${SCIM_SCHEMA_CORE}:Schema`;
export const SCIM_SCHEMA_LIST_RESPONSE = `${SCIM_SCHEMA_CORE}:ListResponse`;

export const ONEROSTER_VERSION = '1.1';
export const ONEROSTER_BASE_PATH = '/api/v1/ims/oneroster/v1p1';
export const SCIM_BASE_PATH = '/api/v1/scim/v2';

/** ServiceProviderConfig — RFC 7643 §8.5 (حداقل قابلیت‌های صادقانهٔ فعلی). */
export function buildScimServiceProviderConfig(baseUrl: string) {
  return {
    schemas: [SCIM_SCHEMA_SERVICE_PROVIDER_CONFIG],
    documentationUri: `${baseUrl}/api/openapi.json`,
    patch: { supported: true },
    bulk: { supported: false, maxOperations: 0, maxPayloadSize: 0 },
    filter: { supported: true, maxResults: 200 },
    changePassword: { supported: false },
    sort: { supported: true },
    etag: { supported: false },
    authenticationSchemes: [
      {
        type: 'oauthbearertoken',
        name: 'Bearer token',
        description: 'توکن tenant در سرآیند Authorization: Bearer <token> (هر توکن قفل یک دانشگاه).',
        primary: true,
      },
    ],
    meta: {
      resourceType: 'ServiceProviderConfig',
      location: `${baseUrl}${SCIM_BASE_PATH}/ServiceProviderConfig`,
    },
  };
}

/** ResourceTypes — RFC 7643 §8.6: User و Group. */
export function buildScimResourceTypes(baseUrl: string) {
  const mk = (id: string, name: string, endpoint: string, description: string) => ({
    schemas: [SCIM_SCHEMA_RESOURCE_TYPE],
    id,
    name,
    endpoint,
    description,
    schema: `${SCIM_SCHEMA_CORE}:${name}`,
    meta: { resourceType: 'ResourceType', location: `${baseUrl}${SCIM_BASE_PATH}/ResourceTypes/${id}` },
  });
  return {
    schemas: [SCIM_SCHEMA_LIST_RESPONSE],
    totalResults: 2,
    Resources: [
      mk('User', 'User', '/Users', 'کاربران (دانشجو/استاد/کارمند) در دامنهٔ دانشگاهِ توکن'),
      mk('Group', 'Group', '/Groups', 'گروه‌های آموزشی/کلاس‌ها در دامنهٔ دانشگاهِ توکن'),
    ],
  };
}

/** Schemas — RFC 7643 §8.7: فهرست طرح‌واره‌های هستهٔ پشتیبانی‌شده. */
export function buildScimSchemas(baseUrl: string) {
  const mk = (id: string, name: string, description: string) => ({
    schemas: [SCIM_SCHEMA_SCHEMA],
    id,
    name,
    description,
    attributes: [] as unknown[],
    meta: { resourceType: 'Schema', location: `${baseUrl}${SCIM_BASE_PATH}/Schemas/${id}` },
  });
  return {
    schemas: [SCIM_SCHEMA_LIST_RESPONSE],
    totalResults: 2,
    Resources: [
      mk(`${SCIM_SCHEMA_CORE}:User`, 'User', 'طرح‌وارهٔ هستهٔ کاربر SCIM 2.0'),
      mk(`${SCIM_SCHEMA_CORE}:Group`, 'Group', 'طرح‌وارهٔ هستهٔ گروه SCIM 2.0'),
    ],
  };
}

/**
 * کشف OneRoster 1.1 — ریشهٔ REST استاندارد.
 * فاز ۱ فقط معرفی سرویس و نقشهٔ منابع است؛ منابع داده در فاز بعد اضافه می‌شوند.
 */
export function buildOneRosterDiscovery(baseUrl: string) {
  const restBase = `${baseUrl}${ONEROSTER_BASE_PATH}`;
  return {
    ok: true,
    standard: 'OneRoster',
    version: ONEROSTER_VERSION,
    status: 'discovery',
    restBaseUrl: restBase,
    documentationUri: `${baseUrl}/api/openapi.json`,
    auth: {
      type: 'Bearer',
      header: 'Authorization',
      note: 'توکن tenant به یک دانشگاه قفل است؛ هر پاسخ فقط دادهٔ همان دانشگاه را دارد.',
    },
    resources: {
      orgs: { url: `${restBase}/orgs`, status: 'planned' },
      schools: { url: `${restBase}/schools`, status: 'planned' },
      courses: { url: `${restBase}/courses`, status: 'planned' },
      classes: { url: `${restBase}/classes`, status: 'planned' },
      users: { url: `${restBase}/users`, status: 'planned' },
      enrollments: { url: `${restBase}/enrollments`, status: 'planned' },
    },
  };
}
