# Plan 3: Shopping cart

## Goal

Keep each customer’s active cart accurate and private, with predictable quantity and price updates.

## Current project areas

- Frontend: `foodify_frontend/src/Component/Cart` and food item components.
- Backend: `foodify_backend/djangoauthapi/food/views.py`, `serializers.py`, and `models.py` (`Cart`).
- APIs include `/food/carts/`, `/food/carts/<id>/`, and the legacy cart aliases.

## Work plan

1. Treat the authenticated user as the sole source of cart ownership; ignore client-supplied user IDs.
2. Validate menu existence and require a positive whole-number quantity. Return a validation response for invalid input.
3. Calculate line totals from server-side menu prices and discounts.
4. Define how repeated adds merge, how quantity zero removes an item, and how completed cart rows are retained for order history.
5. Display item-level errors, totals, and a useful empty-cart state without relying on console messages.

## Acceptance checks

- Customers cannot read or change another customer’s cart.
- Repeated adds merge according to the documented rule; quantity changes update the displayed total.
- Fractional quantities are rejected; the current API audit observed HTTP 200 for quantity `1.5`.
- A missing menu item returns a controlled client error; the current audit observed HTTP 500.
- Cart prices match backend calculations and remain stable through checkout creation.
- UI tests cover add, merge, increase, decrease, remove, empty state, and API failure.
