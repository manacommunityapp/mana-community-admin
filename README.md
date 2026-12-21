# Mana Community Admin

Independent React + TypeScript community administration portal.

## Current foundation

- Cookie-backed Mana login through the shared auth/API SDK.
- Community selection for accounts with multiple workspaces.
- Portal access checks require an administrator role or grant, enabled admin/community module, and selected community.
- The read-only Members page uses the community-scoped summary endpoint, search, and pagination. It requires `VIEW_ADMIN` + `ADMIN_HUB` in addition to the portal gate. The backend requires authentication and enforces the active community for non-superadmin callers, but the summary endpoint itself has no admin-role check; that policy gap is documented in the extraction map.
- The read-only Events page lists upcoming events from `GET /events` and requires `VIEW_EVENTS` + the `EVENTS` module. The SDK does not send a tenant id; the backend resolves the active community from the signed-in user. The endpoint also serves resident clients, so this portal permission gate is not a server-side admin-only restriction. Event management and mutations remain out of scope for this slice.
- The read-only Facilities page lists active resources from `GET /resource-booking/resources`. It requires `VIEW_RESOURCE_BOOKING` + the `BOOKINGS` module. The backend checks that permission and derives the tenant from the authenticated user. Facility changes, slots, bookings, and approvals remain out of scope for this slice.
- The Complaints page uses paginated `GET /helpdesk`, an optional status filter, ticket details, comments and working-status updates. The route requires `Manage Tickets` + the `HELPDESK` module. The backend checks ticket community and permissions. Resolution and closure require their separate proof and resident sign-off workflows.
- The read-only Finance page calls `GET /cfbos/dashboard/summary` and shows collection totals, invoice counts, pending expenses, and aging buckets. It requires `View Finance` + `FINANCE_MGMT`; the backend also checks `View Finance` or `Admin` and uses the community ID in the authenticated principal. Expense mutations, ledgers, and detailed reports are not included.
- The Reports page shows the read-only income and expenditure statement from `GET /finance/reports/income-expenditure`. It requires `VIEW_ADMIN` + `FINANCE_MGMT`; the backend checks `VIEW_ADMIN` and resolves the active community from the authenticated session. Balance sheet, GST, cash book, and bank book reports remain out of scope.
- Member mutations and KYC actions remain disabled until their route, permission, API, and tenant behavior is extracted.

The portal is a local, uncommitted scaffold and is not deployed. Backend authorization remains authoritative.

## Local development

From the frontend workspace root after installing the pnpm workspace dependencies:

    pnpm --filter '@manacommunityapp/community-admin' dev

- `/facility-bookings` — community-scoped paginated booking requests, status filters and pending approval/rejection. Listing requires Manage Resources and the BOOKINGS module; decisions additionally require Approve Bookings and are checked by the backend against booking community and pending approval state.
