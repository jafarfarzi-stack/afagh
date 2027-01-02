/**
 * ════════════════════════════════════════════════════════════════════════
 *  گارد سند OpenAPI و پوشش مسیرهای /v1 (اقدام ۳ موج ۲ — راچت)
 *
 *  چرا وجود دارد:
 *    معیار پذیرش ممیزی: «سند OpenAPI معتبر در CI، نشانی‌های
 *    /v1/ims/oneroster/v1p1 و SCIM». این تست ایستا (بدون DB) تضمین می‌کند:
 *      ۱) سند OpenAPI 3.1 ساختار معتبر دارد (info، paths، operationId یکتا،
 *         پاسخ ۲۰۰، طرح امنیتی، طرح‌وارهٔ خطا).
 *      ۲) هر route.ts زیر src/app/api/v1 در سند ثبت است و برعکس (افزودن
 *         مسیر بدون مستندسازی = شکست).
 *      ۳) مسیرهای کشف SCIM و OneRoster وجود دارند و خروجی سازنده‌هایشان
 *         ساختار استاندارد (URNها، totalResults) را دارد.
 * ════════════════════════════════════════════════════════════════════════
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { buildOpenApiDocument, OPENAPI_VERSION, API_V1_VERSION } from '../src/lib/api-v1/openapi';
import {
  ONEROSTER_BASE_PATH,
  SCIM_BASE_PATH,
  SCIM_CONTENT_TYPE,
  SCIM_SCHEMA_SERVICE_PROVIDER_CONFIG,
  buildOneRosterDiscovery,
  buildScimResourceTypes,
  buildScimSchemas,
  buildScimServiceProviderConfig,
} from '../src/lib/api-v1/standards';

const NEXT = process.cwd();
const API = path.join(NEXT, 'src/app/api');

let pass = 0;
let fail = 0;
const ok = (cond: unknown, msg: string) => {
  if (cond) { pass++; console.log('  ✓ ' + msg); }
  else { fail++; console.error('  ✗ ' + msg); }
};

// ── ۱) اعتبار ساختاری سند OpenAPI ──
const doc = buildOpenApiDocument() as any;
ok(doc.openapi === OPENAPI_VERSION && /^3\.1\./.test(doc.openapi), `نسخهٔ OpenAPI = ${OPENAPI_VERSION}`);
ok(typeof doc.info?.title === 'string' && doc.info.title.length > 0, 'info.title موجود است');
ok(doc.info?.version === API_V1_VERSION, `info.version = ${API_V1_VERSION}`);
ok(doc.components?.securitySchemes?.bearerAuth?.scheme === 'bearer', 'طرح امنیتی bearerAuth تعریف شده');
ok(!!doc.components?.schemas?.Error, 'طرح‌وارهٔ خطای استاندارد Error تعریف شده');
ok(!!doc.components?.parameters?.IdempotencyKey, 'پارامتر Idempotency-Key در components تعریف شده');

const pathKeys = Object.keys(doc.paths ?? {});
ok(pathKeys.length >= 7, `سند حداقل ۷ مسیر دارد (فعلی: ${pathKeys.length})`);
const opIds: string[] = [];
let opsValid = true;
for (const p of pathKeys) {
  ok(p.startsWith('/api/'), `مسیر «${p}» با /api/ شروع می‌شود`);
  const ops = doc.paths[p];
  for (const [method, op] of Object.entries<any>(ops)) {
    if (!/^(get|post|put|patch|delete)$/.test(method)) continue;
    if (!op.operationId) opsValid = false;
    else opIds.push(op.operationId);
    if (!op.tags?.length) opsValid = false;
    if (!op.responses?.['200']) opsValid = false;
  }
}
ok(opsValid, 'همهٔ عملیات‌ها operationId، tag و پاسخ ۲۰۰ دارند');
ok(new Set(opIds).size === opIds.length, `operationIdها یکتا هستند (${opIds.length} عملیات)`);

// ── ۲) پوشش دوطرفهٔ مسیرهای /api/v1 بین فایل‌ها و سند ──
function walkRoutes(dir: string, acc: string[] = []): string[] {
  if (!existsSync(dir)) return acc;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walkRoutes(full, acc);
    else if (e.name === 'route.ts') acc.push(full);
  }
  return acc;
}
const v1Routes = walkRoutes(path.join(API, 'v1')).map((f) => {
  const rel = path.relative(API, f).split(path.sep).join('/').replace(/\/route\.ts$/, '');
  return '/api/' + rel;
});
ok(v1Routes.length >= 6, `مسیرهای /v1 موجود: ${v1Routes.length}`);
const missingInDoc = v1Routes.filter((p) => !pathKeys.includes(p));
ok(missingInDoc.length === 0,
  'هر route.ts زیر /api/v1 در سند OpenAPI ثبت است' + (missingInDoc.length ? ' — بدون سند: ' + missingInDoc.join(', ') : ''));
const missingAsRoute = pathKeys.filter((p) => p.startsWith('/api/v1') && !v1Routes.includes(p));
ok(missingAsRoute.length === 0,
  'هر مسیر /api/v1 سند، فایل route.ts دارد' + (missingAsRoute.length ? ' — بدون فایل: ' + missingAsRoute.join(', ') : ''));
ok(existsSync(path.join(API, 'openapi.json/route.ts')), 'مسیر /api/openapi.json وجود دارد');

// ── ۳) نشانی‌های استانداردها ──
ok(existsSync(path.join(API, 'v1/ims/oneroster/v1p1/route.ts')), 'مسیر /api/v1/ims/oneroster/v1p1 وجود دارد');
for (const leaf of ['ServiceProviderConfig', 'ResourceTypes', 'Schemas']) {
  ok(existsSync(path.join(API, `v1/scim/v2/${leaf}/route.ts`)), `مسیر /api/v1/scim/v2/${leaf} وجود دارد`);
}
const spc = buildScimServiceProviderConfig('https://x.test');
ok(spc.schemas.includes(SCIM_SCHEMA_SERVICE_PROVIDER_CONFIG), 'SCIM ServiceProviderConfig طرح‌وارهٔ استاندارد دارد');
ok(spc.authenticationSchemes[0]?.type === 'oauthbearertoken', 'SCIM احراز هویت Bearer را اعلام می‌کند');
ok(SCIM_CONTENT_TYPE.startsWith('application/scim+json'), 'نوع محتوای SCIM استاندارد است');
const rt = buildScimResourceTypes('https://x.test');
ok(rt.totalResults === 2 && rt.Resources.length === 2, 'SCIM ResourceTypes شامل User و Group است');
const sc = buildScimSchemas('https://x.test');
ok(sc.totalResults === 2 && sc.Resources.every((r) => typeof r.id === 'string' && r.id.includes('urn:ietf:params:scim')), 'SCIM Schemas شناسهٔ URN استاندارد دارد');
const or = buildOneRosterDiscovery('https://x.test');
ok(or.version === '1.1' && or.restBaseUrl.endsWith(ONEROSTER_BASE_PATH), 'OneRoster 1.1 با پیشوند رسمی /api/v1/ims/oneroster/v1p1');
ok(Object.keys(or.resources).length >= 5, 'OneRoster نقشهٔ منابع (orgs/schools/courses/classes/users/enrollments) را اعلام می‌کند');

// ── ۴) مسیرهای v1 از سازنده‌های lib استفاده می‌کنند (نه دادهٔ درون‌خطی) ──
const v1Src = v1Routes
  .concat('/api/openapi.json')
  .map((p) => path.join(API, p.replace(/^\/api\//, '') + '/route.ts'))
  .filter((f) => existsSync(f))
  .map((f) => readFileSync(f, 'utf8'));
ok(v1Src.every((s) => /@\/lib\/api-v1\//.test(s)), 'همهٔ مسیرهای v1 از ماژول‌های lib/api-v1 استفاده می‌کنند');

console.log(`\n${fail === 0 ? '✅' : '❌'} arch-api-v1-openapi.test.ts — pass=${pass} fail=${fail}`);
process.exit(fail === 0 ? 0 : 1);
