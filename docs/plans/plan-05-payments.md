# Plan 5: Payments

## Goal

Support Cash on Delivery and Stripe checkout while keeping payment state, order state, and customer feedback consistent.

## Current project areas

- Frontend: `foodify_frontend/src/Component/Payment`.
- Backend: `foodify_backend/djangoauthapi/food/views.py` (`create_payment`, Stripe success and cancel handlers), payment models, and project settings.

## Work plan

1. Verify payment ownership against the authenticated order and accept only supported payment methods.
2. Make payment creation and history updates idempotent per order and payment attempt.
3. For Stripe, validate the signed provider event/session, order metadata, amount, currency, and final payment status.
4. On success, close only the cart rows captured by that order; preserve items added later.
5. Keep the cart and order recoverable after cancellation or payment failure and show clear retry guidance.
6. Keep secrets in environment configuration and use mocked provider calls in automated tests.

## Acceptance checks

- Customers cannot pay for another account’s order.
- Repeating a COD request does not create duplicate payment-history rows; the current audit observed two rows on retry.
- A paid Stripe callback completes only the matching order. Items added after checkout remain active; the current audit found they were cleared.
- Unpaid, mismatched, duplicate, and invalid callbacks do not mark an order paid.
- Unconfigured Stripe returns a clear service error; no live payment is used in tests.
