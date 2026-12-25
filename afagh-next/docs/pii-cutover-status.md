# PII Cutover Status (2026-12-24)

Non-destructive status snapshot. Raw plaintext PII columns are **still present** alongside encrypted/blind-index columns; no `DROP COLUMN` has been performed.

## Progress (2026-12-25)

- **Backfill executed on production** (`scripts/pii-backfill.mts`, `471c264e`): dry-run inside the `app` container showed only `users.nationalCode` needed backfill (**1735 rows**; all other tables 0). `--execute --table users` completed: remaining = 0, no errors. `admissions_staging.mobileEnc` does **not exist** in production (only in `schema.ts`) — that field was removed from the backfill script; add the column via migration before re-enabling it.
- **P1a writes** (`d66988ce`): every user-creation/edit path now also writes `nationalCodeEnc` + `nationalCodeBlindIndex` via `piiUserFields()` (`src/lib/pii.ts`, context locked to `users.nationalCode`): admissions engine (×2), demo provisioning, admin staff/student creation, migration engine (×3), and the two `userSet` update sites.
- **P1b display reads** (`2c4680e3`): printed forms, doc templates, finance detail/worklist, equivalence forms, graduation/irandoc calls, payroll export, LMS `idnumber`, verification engine, proctor roster, archive, student cards, exam card, transcript, student requests, professor contract — all decode via `decryptPii(nationalCodeEnc)` with raw fallback.
- **P1c equality searches** (`a5b5648e`): login-adjacent lookups (gov SSO, account switch, admissions dedupe, staff/student duplicate checks, template test-send, migration engine existence checks, demo seed, verification same-person/others queries, sanjesh ingest match) now match on `nationalCodeBlindIndex` **OR** raw column (transitional fallback) via `userNcBlindIndex()`. SAHAM report rows decode `nationalCodeEnc` in SQL+JS.
- **Exact-match search migrated** (2026-12-25): all admin national-code searches (students list incl. dedicated NC filter, finance desk page+action, finance worklist, student-cards list, staff list, student report, permissions matrix, advanced search student+staff branches, sanjesh rows page) now use blind-index equality **OR** raw equality when the query normalizes to exactly 10 digits (`usersNcSearchBlind()` in `src/lib/pii.ts`); display values select `nationalCodeEnc` and decode. **Still blocking raw drop**: partial/substring `ILIKE` search (non-10-digit queries) and column sorting by national code (students list `nc` sort) remain on the raw column — blind indexes cannot serve substring/ordering; needs a product decision (drop partial NC search + NC sort, or keep a searchable token column). Other tables (`persons`, `person_source_identities`, `identity_resolution_reviews`, `sanjesh_file_rows`, `admissions_staging`) still have their own raw read/write sites to migrate. `applicant-portal-server.ts` / `print-forms-server.ts` plaintext fallbacks remain until drop. Deploy of `471c264e..a5b5648e` on the server is required for P1a writes to take effect (any user created by old code after the backfill lacks `Enc` — the P1b/P1c raw fallbacks cover this until deploy + re-run of the backfill dry-run).
- **Other tables** (2026-12-25, next commit): `persons` — the only write site (admissions engine) now writes `canonicalNationalCodeEnc` + blind (`PERSONS_NC_CONTEXT`); no reads of the raw column exist. `person_source_identities` / `identity_resolution_reviews` — **no application read/write sites at all** (schema/patches/hardening only), nothing to migrate in code. `sanjesh_file_rows` — ingest match codes and the matched/rows admin pages decode `nationalCodeEnc`; the rows-page `ILIKE` search stays on raw (same partial-search blocker). `admissions_staging` — manual staging insert now writes Enc+blind (`ADMISSIONS_STAGING_NC_CONTEXT`); dedupe/matching reads decode Enc; applicant portal lookup searches **both** blind contexts (sanjesh-copied rows vs manually staged rows) OR raw. `applicant_submissions` writes already Enc+blind; reads decode with cross-table fallback. **Staging blind context unified** (2026-12-25): canonical context is `admissions_staging.nationalCode` (`ADMISSIONS_STAGING_NC_CONTEXT` in `src/lib/pii.ts`). Sanjesh ingest transfer now recomputes the staging blind under that context instead of copying the sanjesh-context blind; the applicant portal still searches both contexts + raw during transition. Existing staging rows are converted with `scripts/pii-backfill.mts --reindex-blind --table admissions_staging` (dry-run counts mismatches; `--execute` updates only mismatched rows; run inside the `app` container like the original backfill). **Executed on production 2026-12-25: 50 mismatched rows → 50 updated → 0 remaining** (deploy of `5ce78617` verified in the same session). The sanjesh-context arm in the portal lookup is now dead (all staging blinds are under the staging context) and can be removed at raw-drop time.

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
