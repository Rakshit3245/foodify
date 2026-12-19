# Customer experience review — 20 October 2026

**Follow-up:** the five main findings below have now been fixed and retested. See [fixes and updated customer feedback](customer-ui-fixes-2026-10-20.md). This document preserves the original findings and evidence.

## Verdict

The core customer journey works in the tested local environment. The application is **not yet ready for an unqualified UI sign-off**: the Food catalog clips names, prices, and purchase controls on phones, and some card content on desktop. Passing API/component tests and absence of horizontal page overflow did not detect this. Fix the catalog before prioritizing new optional features.

This is an observed browser review, not a study with human customers or a production traffic benchmark. Application behavior was not changed in this review; the reusable browser runner was expanded.

## Method and evidence

- Real installed Edge, headless, with the actual React app and Django backend. Disposable QA accounts and the separate QA database; no real payments or customer orders were used.
- Desktop customer workflow, responsive screenshots at 390×844, 768×1024 and 1440×1000; chatbot additionally at 320×568, 844×390 and 390×450. Mobile layouts use browser emulation, not physical phones or Safari.
- [Full journey report](../foodify_backend/djangoauthapi/.qa/browser-review/20261020T130034Z-cdp/results.json): registration through COD checkout, profile, favorites, support, cancellation, bot refresh, logout and admin visibility passed. Its `success` field refers to scripted functional assertions; recorded visual/accessibility findings below remain open.
- [Targeted catalog diagnostic](../foodify_backend/djangoauthapi/.qa/browser-review/20261020T130438Z-cdp/results.json): failed content-containment checks on phone and desktop.
- Frontend: **58/58 tests, 18 suites passed**. Backend: **36/36 passed**. [API audit](../foodify_backend/djangoauthapi/.qa/customer-api-results.json): **78/78 passed**. Production frontend build compiled successfully. Existing test warnings and dependency warnings remain.
- The journey produced 33 page/viewport captures plus six chatbot captures. Screenshot review covered representative customer pages; this is not an exhaustive accessibility certification.

## Feature coverage

| Feature | Fresh verification | Result / limit |
|---|---|---|
| Registration and login | Browser + API/component tests | New disposable customer registered and signed in; invalid/duplicate behavior covered by automated tests |
| Logout | Browser + backend tests | Access/refresh tokens cleared; refresh revocation covered by backend tests; favorite cache key remains in storage |
| Password recovery/change | Backend tests and API audit | Token validation/expiry and password change pass; external email delivery and full browser reset-link journey were not tested |
| Menu and categories | Browser browsing + backend tests | Data loads; **catalog visual test fails**; category/search API coverage does not establish a customer search UI |
| Favorites | Browser + backend tests | Save, reload into Favorites and remove work; discovery via customer navigation needs improvement |
| Profile | Browser + backend tests | Edit name, save and reload persistence pass |
| Saved addresses | Browser create/select + API tests | Address creation and checkout snapshot pass; address update/delete are API-tested, not browser-tested in this run |
| Cart | Browser + API tests | Add and increase/decrease quantity pass; removal, invalid quantities and multi-item totals covered by API tests; missing-image UI and unnamed delete control found |
| Checkout | Browser + API tests | Selected address, server totals and saved order work; duplicate/ownership/availability/service-area rules covered by backend/API tests |
| COD | Browser | Order created and payment route completes; Pending COD correctly remains unpaid |
| Stripe | Mocked backend/API tests | Amount, invalid/unpaid/paid callbacks and retries pass; no hosted Stripe checkout or live payment tested |
| Order history | Browser | Saved item, address, total and status displayed; loading/error/empty checks pass |
| Cancellation and support | Browser + backend tests | Disposable Pending order cancelled; support report stored successfully; support-agent response workflow not tested |
| Chatbot | Browser | **19 answer/state checks pass**, including re-query after cancellation returning Cancelled, signed-out restriction, errors/recovery and order details; six layouts and keyboard closing pass |
| Notifications | Backend tests | Persistence/idempotency/retry tested with mocked delivery; no inbox delivery proof |
| Admin connection | Browser | Test order visible to staff; protected state transitions covered by backend tests; this was primarily a customer review |

## Confirmed findings and recommended priority

### P1 — Food catalog hides essential information and actions

At 390×844, a visible food card shows its image while the name has zero height and price/Add/Save favorite lie outside the card. At desktop size some title/favorite content also exceeds card bounds. A customer cannot reliably browse prices or purchase from this route on a phone. The successful checkout journey used the separate home-page detail flow.

Evidence: [phone catalog](../foodify_backend/djangoauthapi/.qa/browser-review/20261020T130438Z-cdp/food-catalog-phone.png), [desktop catalog](../foodify_backend/djangoauthapi/.qa/browser-review/20261020T130438Z-cdp/food-catalog-desktop.png). Both `Component/Food/Items.css` and `Component/Items/Items.css` define the same global card classes, including fixed height and overflow rules. Consolidate or scope them, allow content-driven card heights, and verify the controls themselves remain visible and clickable.

### P2 — Cart has no fallback for a missing food image

The no-image QA dish requests `https://res.cloudinary.com/drnj3k06u/null` and renders a broken image. Other pages already use a logo fallback. Apply consistent missing-image/error handling in the cart. This demonstrates a missing-image case, not that every catalog image fails.

Evidence: [cart phone](../foodify_backend/djangoauthapi/.qa/browser-review/20261020T130034Z-cdp/cart-phone.png).

### P2 — Some controls have no accessible name

The browser recorded an unnamed cart delete button, saved-address radio and address delete button. Add item/address-specific accessible labels and associate the address radio with its label. Verify keyboard operation and visible focus as well as names.

### P2 — Profile address display is confusing

After saving a delivery address, the upper read-only profile address fields still appear blank, while saved addresses are managed in a separate section below. A customer could think their address was not saved. Replace these duplicate fields with a clear saved-address summary or one dedicated address-management section.

Evidence: [profile desktop](../foodify_backend/djangoauthapi/.qa/browser-review/20261020T130034Z-cdp/profile-desktop.png). The saved address itself did reach checkout and the order correctly.

### P2 — Discount wording can imply a second deduction

Payment shows Subtotal 90.00, Discount -10.00, Shipping 30.00, GST 16.20, Total 136.20. The calculation is correct because 90.00 is already discounted, but the separately displayed negative discount suggests subtracting it again. Label this explicitly as “Subtotal after discount” and “You saved 10.00 (already included)”, or display original subtotal then discount.

Evidence: [payment phone](../foodify_backend/djangoauthapi/.qa/browser-review/20261020T130034Z-cdp/payment-phone.png).

## Customer-experience suggestions

1. Fix the catalog and the confirmed UI issues above before adding more features.
2. Make Favorites reachable from the main/profile navigation; currently the review had to navigate directly to its route. Add customer-facing food search when the catalog grows.
3. Reduce mobile scrolling in cart/profile forms. Keep the total and checkout action easy to find; offer address entry directly during checkout.
4. Use consistent currency formatting and clearer button text, such as “Place COD order” instead of “Continue” for the final payment action.
5. Clear account-specific favorite cache on logout or key it by customer. The browser confirms the key remains; cross-account stale favorite presentation still needs a dedicated test.
6. Add a confirmation before immediate cancellation to reduce accidental taps. Keep truthful order updates; do not add an ETA until reliable data exists.
7. Give the support report a reference/status and a way to view replies. Current browser coverage establishes submission only.
8. Keep broader enhancements—live GPS, coupons, reviews, reorder, generative AI—behind the core usability fixes.

## Remaining release checks

- Re-test catalog purchase controls on real mobile hardware after correction, including touch and software keyboard behavior.
- Verify the actual Stripe hosted test checkout, email inbox delivery, password-reset link journey, and intended support handling.
- Test production configuration, delivery-area settings and realistic API load separately. This local run does not prove production security, speed or reliability.
- Re-run the expanded browser suite after fixes and assert content visibility, accessible names and image fallback behavior, not only page overflow.
