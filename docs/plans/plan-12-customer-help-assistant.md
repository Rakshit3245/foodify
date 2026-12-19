# Plan 12 — Customer help assistant

## Goal

Give customers a small, accessible help panel available across customer-facing pages. It should answer common Foodify questions from verified application behavior and help signed-in customers check the status of their own orders.

## Scope

- Add a fixed bottom-corner launcher and responsive chat panel to customer pages; do not show it in the admin app.
- Provide useful answers and page links for ordering, menu browsing, payment methods, delivery coverage, cancellation, and order support.
- For order questions, use the existing authenticated `GET /food/orders/` endpoint and only display orders returned for the current customer. Support a requested order number, the latest active/recent order, and recent order history.
- Answer status/updates, ETA availability, ordered items, totals, payment method/status, delivery address, placed date, cancellation eligibility, and support steps from the returned order data and current application rules.
- Clearly direct customers to sign in when order data is requested while signed out.
- Avoid inventing restaurant hours, delivery ETAs, service coverage, or contact details that the app does not configure.
- Keep the first version deterministic and local; no external AI service or additional backend endpoint is required.

## Acceptance criteria

- The launcher is keyboard accessible, has an accessible name, opens and closes the panel, and supports a compact mobile layout.
- The conversation has a welcome prompt, common question shortcuts, a labeled input, a send action, and readable status/error states.
- Order lookup handles authentication, loading, request failure, no orders, the latest active/recent order, and a matching order number.
- Order-related questions are classified into supported facts/actions, and answers use the selected order record rather than generic canned responses.
- Order information is requested only from the existing customer-scoped endpoint and never from an admin-wide endpoint.
- Unknown questions get a clear fallback with links to useful customer pages; the assistant does not fabricate policy or operational information.
- Tests cover common FAQ routing, order-intent classification, order-data answers, and lookup cases; the frontend production build succeeds.

## Implementation sequence

1. Inspect existing customer routes, order API, and verified policy/configuration facts.
2. Build the accessible help widget and deterministic FAQ responses.
3. Add owner-scoped order lookup and links to existing help/order flows.
4. Add focused component tests, run the frontend test suite and production build, and record results below.

## Verification

- [x] Assistant FAQ and fallback component tests pass.
- [x] Signed-out and signed-in order lookup component tests pass.
- [x] Frontend test suite and production build pass.
- [x] Real-browser screenshots reviewed for customer-only placement and desktop/mobile layout.

Latest verification (2026-10-17): 22 focused assistant tests pass and the production build compiles successfully. The earlier full frontend run passed 56 tests across 18 suites. The extended `qa_customer_cdp.mjs` runner passed in real headless Edge against the isolated QA backend, with 17 assistant answer/state checks and six assistant viewport checks. Screenshots were inspected at 320×568, 390×844, 844×390, 390×450, 768×1024, and 1440×1000. Mobile sizes are browser emulation, not physical-device testing.

The browser review found and fixed address-change intent precedence, landscape panel clipping, and lost keyboard focus after Escape. Payment-status questions now receive the specific payment answer. Signed-out, no-order, missing-order, network-failure/recovery, Enter submission, Escape, focus restoration, and admin-hidden behavior passed. The runner also completed registration, login, saved address, COD checkout, customer order history, and admin order visibility using disposable QA accounts.

Evidence: [browser results](../../foodify_backend/djangoauthapi/.qa/browser-review/20261017T170508Z-cdp/results.json), [phone screenshot](../../foodify_backend/djangoauthapi/.qa/browser-review/20261017T170508Z-cdp/assistant-phone.png), [landscape screenshot](../../foodify_backend/djangoauthapi/.qa/browser-review/20261017T170508Z-cdp/assistant-landscape.png), and [desktop screenshot](../../foodify_backend/djangoauthapi/.qa/browser-review/20261017T170508Z-cdp/assistant-desktop.png).

## Notes

- This first version is an FAQ assistant, not a generative AI chatbot. It answers only supported questions and routes ambiguous questions to the existing order/support pages.
- The app has no configured ETA or universal delivery-area/contact policy, so the assistant must tell customers where to check those details instead of guessing.
- Order details are read from the signed-in customer's own orders. This adds richer order-aware answers, while unsupported requests still get a clear fallback instead of invented facts.
