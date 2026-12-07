# Admin Lists and Security Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove silent truncation from seven admin lists and fix missing HTTP security headers and spreadsheet formula injection.

**Architecture:** Preserve existing client-side filters and list interactions by incrementally loading fixed pages through authenticated admin APIs. Keep server-side query limits, total counts, RLS, and module authorization. Add global security headers in Next config and sanitize CSV text cells.

**Tech Stack:** Next.js 16 App Router, React 19, Supabase JS, TypeScript, Zod, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-06-admin-lists-security-design.md`

## Global Constraints
- Do not overwrite existing user changes; preserve behavior and permissions.
- Admin APIs must authenticate and enforce module view permission.
- Each Supabase request returns a bounded page; never remove limits to mask truncation.
- All UI copy/comments remain Bahasa Indonesia.
- Deploy migration 026 before dashboard code requiring its RPC.

## Review Focus
- A non-owner/technician must not fetch another technician's orders; honor existing RLS.
- A rejected/failed page request must not silently report that the whole list loaded.
- Empty and final pages must not duplicate records or leave the load control stuck.
- Formula prefixes `=`, `+`, `-`, `@`, tab, CR, and leading whitespace must not execute in spreadsheet clients; numeric amounts stay numeric.
- Headers must not block the existing app's embeds, assets, or payment/admin routes.

---

### Task 1: Protect CSV report cells

**Files:**
- Modify: `lib/admin/report.ts`
- Test: `lib/admin/report.test.ts`

**Interfaces:** Keep `reportToCsv(lines: ReportLine[]): string` stable.

- [ ] Add tests for dangerous text prefixes and preserve numeric values / normal CSV quoting.
- [ ] Run `npx.cmd vitest run lib/admin/report.test.ts`; confirm formula test fails before fix.
- [ ] Update `csvCell` to quote as before and prefix risky text cells with apostrophe; do not prefix numbers.
- [ ] Run focused test and confirm pass.

### Task 2: Add global security headers

**Files:**
- Modify: `next.config.ts`

**Interfaces:** `NextConfig.headers()` only; no route API changes.

- [ ] Add global `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, restrictive `Permissions-Policy`, and HSTS (`max-age=31536000; includeSubDomains`) for HTTPS deployment.
- [ ] Keep CSP out of scope; validate that headers config typechecks.
- [ ] Run `npx.cmd tsc --noEmit` and `npx.cmd eslint next.config.ts`.

### Task 3: Paginated order list

**Files:**
- Modify: `app/admin/(dashboard)/order/page.tsx`
- Modify: `app/admin/(dashboard)/order/order-manager.tsx`
- Existing API: `app/api/admin/orders/route.ts`

**Interfaces:** Keep endpoint contract `{ data: { items: Order[]; total: number; limit: number; offset: number } }`; fixed client page size 50.

- [ ] Load initial 50 orders through the existing API from the server page, retaining customer/device option queries.
- [ ] Add “Muat lagi” client action using `apiRequest`, append only successful page results, and prevent concurrent duplicate loads.
- [ ] Keep existing search/filter/sort and change count/help text to `Menampilkan N dari T order`.
- [ ] Test helper logic if extracted; otherwise verify via typecheck/build and check existing route contracts.

### Task 4: Paginate other six main admin lists

**Files:**
- Modify: `app/admin/(dashboard)/pelanggan/page.tsx`, `pelanggan/customer-manager.tsx`
- Modify: `app/admin/(dashboard)/invoice/page.tsx`, `invoice/invoice-manager.tsx`
- Modify: `app/admin/(dashboard)/booking/page.tsx`, `booking/booking-manager.tsx`
- Modify: `app/admin/(dashboard)/perangkat/page.tsx`, `perangkat/device-manager.tsx`
- Modify: `app/admin/(dashboard)/garansi/page.tsx`, `garansi/warranty-manager.tsx`
- Modify: `app/admin/(dashboard)/testimoni/page.tsx`, `testimoni/testimonial-manager.tsx`
- Modify: `app/api/admin/bookings/route.ts` (create)

**Interfaces:** Use existing paginated GET APIs for customers/invoices/devices/warranties/testimonials. Create booking GET response matching `{ data: { items, total, limit, offset } }`, with auth and `bookings:view` permission.

- [ ] Add booking query schema with bounded limit and nonnegative offset; API query requires staff session and bookings view permission.
- [ ] Change each server page to fetch first page via API, keeping create/edit option data bounded and behavior unchanged.
- [ ] Add `total` and loading state to each list manager; append more on button click and preserve existing client-side search/filter.
- [ ] Do not auto-load all rows; stop at total and surface request errors using existing error/toast patterns.
- [ ] Verify permission checks and list behavior per module.

### Task 5: Ledger and final verification

**Files:**
- Modify: `docs/task-ledger.md`

- [ ] Record scope, files, actual test commands, and evidence without overwriting existing ledger rows.
- [ ] Run `npm test`, `npx.cmd tsc --noEmit`, `npx.cmd eslint .`, and `npm run build`.
- [ ] Review `git diff` and `git status`; make no commit unless requested.
- [ ] Confirm no remaining dashboard table query without an intentional bound or aggregate.
