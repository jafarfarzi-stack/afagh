# External Official Sources — Verified via WebFetch (2026-12-24)

Only URLs below were successfully fetched and their content verified verbatim. Do NOT cite unverified URLs or invent references. Additional fetches failed due to sandbox network restrictions (`WebFetch local fallback disabled`, direct `curl` exit 35 SSL connect error). Keep the existing qualifier «منابع بیرونی نیازمند تأیید جداگانه» only for items NOT in this verified list.

1. **Clickjacking Defense Cheat Sheet — OWASP Cheat Sheet Series**
   - URL: https://cheatsheetseries.owasp.org/cheatsheets/Clickjacking_Defense_Cheat_Sheet.html
   - Verified facts:
     - Prefer CSP `frame-ancestors` over X-Frame-Options; `frame-ancestors 'self'` allows framing only by same origin; `'none'` blocks all framing. Always use single quotes around `'self'`/`'none'`.
     - X-Frame-Options: `DENY` or `SAMEORIGIN`; `ALLOW-FROM` is obsolete and fails open. Never use wildcard `*` framing policy.
     - Both must be HTTP response headers (never `<meta http-equiv>`). `frame-ancestors` cannot be delivered via `<meta>`.
     - Apply across all HTML responses at a central layer and verify proxies/edge do not strip or set conflicting headers.

2. **Next.js Configuration: `headers` — Next.js Docs**
   - URL: https://nextjs.org/docs/app/api-reference/config/next-config-js/headers
   - Verified facts:
     - Custom response headers set via `async headers()` entries `{ source, headers: [{ key, value }] }`.
     - Official doc shows `{ key: 'X-Frame-Options', value: 'SAMEORIGIN' }` and notes `X-Frame-Options` is superseded by CSP `frame-ancestors` (modern browsers favor `frame-ancestors`).
     - Links to Next.js CSP guide: https://nextjs.org/docs/app/guides/content-security-policy (URL listed in fetched page; guide content itself not fetched — cite as linked reference only).

3. **Understanding Success Criterion 2.4.11: Focus Not Obscured (Minimum) — W3C WAI WCAG 2.2**
   - URL: https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html
   - Verified facts:
     - Level AA criterion: when a UI component receives keyboard focus, the component is **not entirely hidden due to author-created content**.
     - Sticky headers/footers are explicitly named as a risk: they can cover focused components during Tab navigation; **Failure F110** = sticky header/footer completely hiding focused elements.
     - Sufficient technique **C43**: CSS `scroll-padding` so focused content scrolls into view without being covered (note: URL of C43 page https://www.w3.org/WAI/WCAG22/Techniques/css/C43.html was referenced in the fetched page, C43 page itself returned fetch error — cite C43 technique number via the verified Understanding page).

4. **5.10. Row Security Policies — PostgreSQL Documentation (current)**
   - URL: https://www.postgresql.org/docs/current/ddl-rowsecurity.html
   - Verified facts:
     - Once `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` is set, all ordinary reads/modifications must be allowed by a policy; **default-deny: if no policy applies, no rows are visible or modifiable**.
     - Superusers and roles with `BYPASSRLS` always bypass RLS; **table owners normally bypass RLS unless `ALTER TABLE ... FORCE ROW LEVEL SECURITY` is set** (directly supports our `appDb` `afagh_app` NOSUPERUSER NOBYPASSRLS non-owner pool design and explains why owner `DATABASE_URL` pool bypasses RLS).
     - Permissive policies combine with `OR`; restrictive policies (`AS RESTRICTIVE`) combine with `AND`.
