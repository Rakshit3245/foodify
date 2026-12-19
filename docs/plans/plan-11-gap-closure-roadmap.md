# Plan 11: Step-by-step missing-gap closure roadmap

## Purpose and status

This document turns the gaps found in the customer-flow review into an ordered implementation plan. The documentation plan is complete; implementation progress is tracked by the checkboxes below. Mark a task complete only after its acceptance checks and regression tests pass.

The initial isolated audit recorded 67 of 77 API checks passing. The latest detailed results are in [`customer-api-results.json`](../../foodify_backend/djangoauthapi/.qa/customer-api-results.json) and pass 78/78, including checkout's browser CORS preflight for the idempotency header. The audit found customer ownership bypasses on legacy order routes, incomplete multi-item order data, missing order address, payment retry/cart lifecycle problems, quantity/menu validation issues, and logout failure. Steps 0–7 are implemented and covered by API, backend, and frontend regression checks. Step 8 has passed the isolated Edge browser flow and screenshot review; the driver-free runner and evidence are recorded in [Plan 10](plan-10-test-automation.md).

## Step 0 — Close security and session blockers (P0)

Related plan: [Plan 1 — Authentication and sessions](plan-01-authentication-and-sessions.md); [Plan 6 — Orders and delivery](plan-06-orders-and-delivery.md).

- [x] Audit every order create, read, update, and delete route, including legacy aliases.
- [x] Derive order and cart ownership only from the authenticated user; reject cross-customer cart IDs and owner changes.
- [x] Restrict delivery-status changes to administrators through the single validated status endpoint.
- [x] Make logout revoke the refresh token reliably and clear all frontend session state; the current audit observed HTTP 400.
- [x] Add regression tests for every route alias, both customer and admin roles, and invalid/expired tokens.

**Exit checks:** a customer cannot read, create, transfer, delete, or change status on another customer's order; all prohibited requests return a controlled 4xx response; logout succeeds and the revoked refresh token cannot be reused.

## Step 1 — Preserve the whole order and delivery address (P0)

Related plan: [Plan 4 — Checkout](plan-04-checkout.md); [Plan 6 — Orders and delivery](plan-06-orders-and-delivery.md); [Plan 7 — Customer profile and addresses](plan-07-profile-and-addresses.md).

- [x] Store every checkout line as an order item linked to the order, with a purchase-time item name, quantity, unit price, discount, and line total.
- [x] Store a snapshot of the selected delivery address on the order so later address edits cannot change history.
- [x] Return all order lines, address, subtotal, discount, shipping, GST, total, payment state, and status from order APIs.
- [x] Make order creation transactional and safe to retry; reject an empty cart and prevent duplicate orders from repeated submits.
- [x] Connect address selection to checkout and show the final address and itemized total before payment.

**Exit checks:** a two-item order still shows both items and the original address after the cart or saved address changes; UI and API totals match; retrying checkout cannot duplicate an order.

## Step 2 — Harden cart validation and payment lifecycle (P0)

Related plan: [Plan 3 — Shopping cart](plan-03-shopping-cart.md); [Plan 5 — Payments](plan-05-payments.md).

- [x] Reject fractional, zero, negative, and malformed quantities; return a client validation error for a missing menu item.
- [x] Recalculate price and discount on the server from current catalog data; never trust client totals.
- [x] Make COD payment history idempotent so retry does not create duplicate records.
- [x] Tie Stripe completion to the exact order and captured cart rows; preserve cart items added after checkout.
- [x] Test duplicate, unpaid, mismatched, invalid, and repeated payment callbacks; keep failed/cancelled checkout recoverable.
- [x] Show cart, checkout, and payment request failures in the UI with a clear retry action.

**Exit checks:** the cart and order totals match; a repeated payment request does not duplicate history; payment completion changes only the intended order and cart rows.

## Step 3 — Complete basic order fulfillment (P1)

Related plan: [Plan 6 — Orders and delivery](plan-06-orders-and-delivery.md); [Plan 8 — Admin operations](plan-08-admin-operations.md).

- [x] Define allowed order states and transitions, such as Pending, Confirmed, Preparing, Out for delivery, Delivered, and Cancelled.
- [x] Add a customer cancellation action for orders that have not passed the cancellation cutoff; enforce the cutoff on the server. Cancellation closes at Confirmed, and paid Stripe orders require support.
- [x] Let staff update fulfillment through the protected admin flow and record status-change time and actor.
- [x] Show the current state and last update in customer order history; an ETA is omitted because operations do not currently maintain a reliable estimate.
- [x] Update the About-page tracking answer to describe only behavior the app actually supports.

**Exit checks:** customers cannot make themselves Delivered; invalid state transitions are rejected; the displayed history matches backend state. Live GPS and courier assignment are optional for a simple first release.

## Step 4 — Restore account recovery and profile actions (P1)

Related plan: [Plan 1 — Authentication and sessions](plan-01-authentication-and-sessions.md); [Plan 7 — Customer profile and addresses](plan-07-profile-and-addresses.md).

- [x] Add a forgot-password request and secure, expiring reset flow; connect it to the frontend login screen.
- [x] Make the profile Edit action save supported fields or remove/disable it with clear read-only labeling.
- [x] Add visible success and validation feedback to profile and address operations.
- [x] Add regression tests for reset-token expiry, invalid tokens, password change, and profile ownership.

**Exit checks:** a customer can recover an account without an existing session, cannot reset another user's password, and can tell whether profile/address changes succeeded.

## Step 5 — Add essential catalog and delivery rules (P1)

Related plan: [Plan 2 — Menu and catalog](plan-02-menu-and-catalog.md); [Plan 8 — Admin operations](plan-08-admin-operations.md).

- [x] Add an admin-controlled availability/sold-out state to menu items and prevent unavailable items from being purchased.
- [x] Decide supported delivery postcodes/service areas and validate the chosen address before checkout. Operators configure `FOODIFY_DELIVERY_PINCODES`; blank means unrestricted until service coverage is defined.
- [x] Move shipping and tax rules into documented server configuration instead of duplicating fixed values in frontend and backend.
- [x] Test unavailable items, unsupported postcodes, and fee/tax calculations.

**Exit checks:** customers cannot order a sold-out item or check out to an unsupported area; totals are calculated once by the backend and match the UI.

## Step 6 — Add customer communication and support (P1/P2)

Related plan: [Plan 5 — Payments](plan-05-payments.md); [Plan 6 — Orders and delivery](plan-06-orders-and-delivery.md).

- [x] Send an order confirmation and payment result through a configured email channel.
- [x] Notify customers when fulfillment status changes; start with email, then add SMS/push only if required.
- [x] Provide a help/contact path for a customer to report a problem against a specific order.
- [x] Keep notification delivery retryable and avoid duplicate messages on payment callbacks.

**Exit checks:** messages use persisted order data, avoid leaking another customer's details, and have automated tests with the provider mocked.

## Step 7 — Decide optional customer-retention features (P2)

Related plan: [Plan 2 — Menu and catalog](plan-02-menu-and-catalog.md); [Plan 9 — UI, UX, and accessibility](plan-09-ui-ux-accessibility.md).

- [x] Implement customer favorites with persistence, or remove the current placeholder route/link until it is ready.
- [x] Decide whether this release needs promo codes, product ratings/reviews, and reorder-from-history. Deferred from the simple delivery MVP.
- [x] If enabled, add ownership, validation, moderation, and abuse-prevention rules to the API as well as the UI. These features are not enabled in this release.
- [x] Decide whether Foodify remains a single-catalog service; restaurant/branch/vendor selection is only needed for a marketplace model. Foodify remains single-catalog.

**Exit checks:** every visible feature is functional or clearly labeled as unavailable; optional features do not block the core order journey.

## Step 8 — Verify UI/UX and release readiness (P0 gate)

Related plan: [Plan 9 — UI, UX, and accessibility](plan-09-ui-ux-accessibility.md); [Plan 10 — Test automation and release checks](plan-10-test-automation.md).

- [x] Run frontend tests, backend tests, API audit, and Django system checks.
- [x] Run a real browser flow using a disposable database from registration through order history; exercise COD and keep Stripe calls isolated/mocked.
- [x] Add a reusable Selenium runner, an isolated backend-origin setting, and disposable customer/admin QA accounts for the browser flow.
- [x] Review customer and admin screens at phone, tablet, and desktop sizes; verify keyboard use, labels, focus, loading, empty, and error states.
- [x] Build the production frontend; the build succeeds. Existing non-blocking Babel preset and Browserslist update warnings remain.
- [x] Re-run the complete audit and attach screenshots/results to the release review.

**Exit checks:** no P0/P1 item remains open; all automated checks pass; browser review confirms layout and essential interactions; checkout and order history agree on the saved order.

Automated verification after implementation: Django suite (34 tests), React suite (36 tests across 17 suites), isolated customer API audit (78/78), Django checks, migration-drift check, and production frontend build pass. The live Edge browser run covers registration through admin order visibility and validates customer/admin error states, the customer empty state, keyboard focus, accessible control names, and no horizontal overflow at all six viewport/screen combinations. Screenshots and JSON results are linked in [Plan 10](plan-10-test-automation.md). Browser review exposed and fixed the checkout CORS preflight rejection of `Idempotency-Key`, and it exposed the customer false-empty error state. Both order pages now have distinct loading/empty/error states, keyboard-accessible horizontal scrolling, and self-contained admin navigation icons.

## Suggested completion order

Complete Steps 0–2 before adding optional features. Complete Steps 3–6 for a dependable basic delivery service. Step 7 is product-scope dependent. Step 8 is the release gate and must be repeated after fixes.
