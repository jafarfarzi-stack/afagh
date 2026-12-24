# PII Cutover Status (2026-12-24)

Non-destructive status snapshot. Raw plaintext PII columns are **still present** alongside encrypted/blind-index columns; no `DROP COLUMN` has been performed.

## Raw vs encrypted PII columns in `src/db/schema.ts`

| Table | Raw plaintext column(s) | Encrypted + blind-index column(s) |
| --- | --- | --- |
| `persons` (L44–60) | `canonicalNationalCode` | `canonicalNationalCodeEnc`, `canonicalNationalCodeBlindIndex` (`idx_persons_nc_blind`) |
| `person_source_identities` (L62–90) | `sourceNationalCode` | `sourceNationalCodeEnc`, `sourceNationalCodeBlindIndex` (`idx_psi_source_nc_blind`) |
| `identity_resolution_reviews` (L92–120) | `sourceNationalCode`, `candidateNationalCode` | `sourceNationalCodeEnc` / `sourceNationalCodeBlindIndex`, `candidateNationalCodeEnc` / `candidateNationalCodeBlindIndex` |
| `users` (L122–170) | `nationalCode` | `nationalCodeEnc`, `nationalCodeBlindIndex` (`idx_users_nc_blind`) |
| `sanjesh_file_rows` (L389–422) | `nationalCode` | `nationalCodeEnc`, `nationalCodeBlindIndex` (`idx_sanjesh_file_rows_nc_blind`) |
| `admissions_staging` (L440–475) | `nationalCode`, `mobile` | `nationalCodeEnc`, `nationalCodeBlindIndex` (`idx_adm_stg_nc_blind`) |
| `applicant_submissions` (L477–503) | *(none — already encrypted-only)* | `nationalCodeEnc`, `nationalCodeBlindIndex VARCHAR(64) NOT NULL` (`idx_applicant_submissions_nc_blind`), `mobileEnc` |

The plaintext column remains the source of truth until full cutover on the 6 tables that still carry it; `src/db/schema.ts` L50–51 documents this explicitly. `sanjesh_file_rows` and `admissions_staging` are in the `REVOKE SELECT` deny list in `src/db/pg-hardening.sql` for `afagh_app`.

`applicant_submissions` has `nationalCodeBlindIndex NOT NULL` and a dedicated index, so new applicant writes must always supply it.

## Crypto helper usage (`src/lib/pii.ts`)

- `piiKey()` / `piiKeyPrevious()` (L137, L163): key derivation from `AFAGH_PII_KEY` (fail-closed in production) and optional `AFAGH_PII_KEY_PREVIOUS` for rotation; `piiKey` also backs `blindIndex()` (L293–299, HMAC-SHA256 with mandatory per-table context).
- `encryptPii` / `decryptPii` / `blindIndex` / `maskPii` (L210, L237, L293, L317): AES-256-GCM `v1:iv:tag:data` envelope, same contract as `src/lib/samin/crypto.ts`.
- `src/lib/applicant-portal-server.ts` (L213–215 writes; L470–477 reads): writes `nationalCodeEnc`, `mobileEnc`, blind indexes; `decryptPii` with plaintext fallback during migration.
- `src/lib/print-forms-server.ts` (L177–179, L262–267): `safeDecryptPii` for printable student/applicant documents, with plaintext fallback.
- `src/lib/sanjesh/ingest.ts` (L223): writes `nationalCodeEnc` (+ blind index) for imported rows.

## Remaining cutover steps

1. Backfill `*Enc` and `*BlindIndex` idempotently (`WHERE ...Enc IS NULL`) for every existing row in the 6 tables that still have plaintext columns; verify `COUNT(*) WHERE nationalCodeEnc IS NULL = 0` and confirm blind-index HMACs match plaintext (using per-table context).
2. Migrate remaining read/write sites off plaintext `nationalCode` / `sourceNationalCode` / `mobile` onto `decryptPii` (reads) and `encryptPii` + `blindIndex` (writes), including `src/lib/print-forms-server.ts` and `src/lib/applicant-portal-server.ts` fallback branches.
3. Switch equality searches to the blind-index columns; add unique indexes where needed and check collision-free backfill.
4. Verify `SELECT` privileges / RLS for `afagh_app` never expose `*Enc` or raw columns unnecessarily (secret/archive tables already have `REVOKE SELECT`).
5. Only after full verification and a confirmed backup: drop the plaintext columns in a separate incremental migration and remove plaintext fallbacks; unset `AFAGH_PII_KEY_PREVIOUS` after key rotation re-encryption.
