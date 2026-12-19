# Plan 4: Checkout

## Goal

Turn a customer’s active cart into one complete, reviewable order with correct item details, address, and totals.

## Current project areas

- Frontend: `foodify_frontend/src/Component/Cart/Cart.js`, `Payment/Payment.js`, and address components.
- Backend: `foodify_backend/djangoauthapi/food/views.py` (`create_order`), models, and serializers.

## Work plan

1. Require an authenticated customer and derive the order owner and cart rows from that session.
2. Snapshot every purchased cart line into order items so later cart or menu changes cannot rewrite order history.
3. Select and validate a saved delivery address, and store an order-time address snapshot.
4. Calculate subtotal, discounts, shipping, tax, and total once on the server; return a line-by-line summary to the UI.
5. Make order creation safe against duplicate submissions and preserve an actionable checkout state when the request fails.

## Acceptance checks

- Empty checkout is rejected; another user’s cart cannot be included.
- A two-item cart produces two durable order lines with their names, quantities, and prices. The current audit found the response only exposed the final cart item.
- The selected delivery address is associated with the order; current orders have no delivery-address field.
- UI and API totals agree for discounts, shipping, and GST, including decimal rounding.
- Repeated submission does not create duplicate orders; retry behavior is tested.
