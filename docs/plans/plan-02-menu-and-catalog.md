# Plan 2: Menu and catalog

## Goal

Help customers browse food, find items, understand prices and discounts, and reach an item’s add-to-cart action on desktop and mobile.

## Current project areas

- Frontend: `foodify_frontend/src/Component/Food`, `Items`, `Menu`, `Menu2`, `Home`, and `Favourite`.
- Backend: `foodify_backend/djangoauthapi/food/models.py`, `serializers.py`, `views.py`, and `urls.py`.
- APIs include `/food/menu/`, `/food/menu/<id>/`, `/food/food/search/<name>/`, and `/food/food-by-category-id/`.

## Work plan

1. Establish a single menu-item and category response shape, including image URL, base price, discount, and final price.
2. Provide clear loading, empty, search-no-results, and API-error states.
3. Check that category selection and search work together and do not leave stale results on screen.
4. Make menu cards fit narrow screens; keep names, prices, discounts, and actions within each card.
5. Decide whether favourites are in scope for this release. The current page is a “coming soon” placeholder; either implement persisted favourites or hide/label the entry clearly.

## Acceptance checks

- Public menu, category filters, item detail, and search return consistent item data.
- Missing item IDs return a client error rather than a server error.
- Long names, missing images, zero discount, and large prices render without overlap at mobile and desktop widths.
- Admin-only catalog writes are rejected for customer accounts.
- UI tests cover loading, empty, error, category, search, and add-to-cart behavior.
