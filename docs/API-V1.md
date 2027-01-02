# API نسخه‌بندی‌شدهٔ آفاق — `/api/v1` (اقدام ۳ موج ۲ — فاز ۱)

> وضعیت: **فاز ۱ — کشف و قرارداد**. نقاط کشف سرویس و سند OpenAPI فعال‌اند؛
> مسیرهای دادهٔ واقعی (SCIM Users/Groups و OneRoster users/enrollments) در
> فاز بعد و روی لایهٔ توکن tenant + `withUserRls` اضافه می‌شوند.

## نقاط فعال

| مسیر | توضیح |
|---|---|
| `GET /api/openapi.json` | سند OpenAPI 3.1 (منبع واحد: `src/lib/api-v1/openapi.ts`) |
| `GET /api/v1` | نمایهٔ API: نسخه، سند، نشانی استانداردها و فهرست نقاط |
| `GET /api/v1/health` | سلامت سبک (بدون DB؛ بررسی عمیق زیرساخت‌ها در `/api/health`) |
| `GET /api/v1/ims/oneroster/v1p1` | کشف OneRoster 1.1 (پیشوند رسمی REST) |
| `GET /api/v1/scim/v2/ServiceProviderConfig` | SCIM 2.0 RFC 7643 §8.5 |
| `GET /api/v1/scim/v2/ResourceTypes` | SCIM 2.0 RFC 7643 §8.6 (User/Group) |
| `GET /api/v1/scim/v2/Schemas` | SCIM 2.0 RFC 7643 §8.7 |

پاسخ‌های SCIM با `Content-Type: application/scim+json; charset=utf-8` و
`Cache-Control: public, max-age=300` برگردانده می‌شوند.

## قرارداد `Idempotency-Key`

پیاده‌سازی ناب در `src/lib/api-v1/idempotency.ts`:

- سرآیند اختیاری `Idempotency-Key`: ۸ تا ۲۵۵ کاراکتر از `[A-Za-z0-9._:-]`.
- `runIdempotent(req, handler, store)`:
  - بدون سرآیند ⇒ عبور مستقیم.
  - کلید نامعتبر ⇒ `400 INVALID_IDEMPOTENCY_KEY`.
  - همان کلید + همان اثرانگشت (متد + مسیر + هش بدنه) ⇒ بازپخش پاسخ ذخیره‌شده با
    هدر `Idempotency-Replayed: true`.
  - همان کلید + محتوای متفاوت یا پردازش هم‌زمان ⇒ `409 IDEMPOTENCY_CONFLICT`.
  - خطای هندلر ⇒ کلید آزاد می‌شود تا تلاش دوباره ممکن باشد.
- حافظهٔ پیش‌فرض درون‌پردازه‌ای با TTL ۲۴ ساعته است (تک‌نمونه)؛ نسخهٔ
  چندنمونه‌ای پایدار نیازمند جدول پایگاه‌داده است (فاز بعد، وابسته به مهاجرت
  اسکیما — اقدام ۲).

## گاردهای CI

- `tests/arch-api-v1-openapi.test.ts` — اعتبار ساختاری سند OpenAPI و پوشش
  دوطرفهٔ مسیرها: افزودن `route.ts` تازه زیر `src/app/api/v1` بدون ثبت در سند
  (یا مسیر بی‌فایل در سند) تست را می‌شکند.
- `tests/api-v1-idempotency.test.ts` — رفتار بازپخش/تعارض/انقضا/هم‌زمانی.
