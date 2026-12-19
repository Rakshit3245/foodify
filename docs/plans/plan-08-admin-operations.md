# Plan 8: Admin operations

## Goal

Give authorized staff reliable tools to manage the catalog, categories, customers, orders, and sales overview.

## Current project areas

- Frontend: `foodify_frontend/src/App2.js` and `src/Component/Admin*`, `Dashboard`.
- Backend: `foodify_backend/djangoauthapi/food` and `account` views, serializers, permissions, and URLs.

## Work plan

1. Define administrator permissions centrally and enforce them at every API endpoint, not only in the frontend.
2. Review catalog/category create, edit, and delete flows, including image upload and validation.
3. Restrict customer data and order reporting to administrator roles.
4. Route fulfillment changes through the validated status endpoint and record who changed what and when.
5. Make dashboard totals, date ranges, refresh behavior, and empty/error states accurate and understandable.

## Acceptance checks

- Customer JWTs are denied all administrator APIs, including legacy aliases.
- Admin catalog and order changes persist and return validation errors in the UI.
- Dashboard metrics match the API data and do not double-count pending or failed payments as revenue.
- Search, refresh, and responsive table behavior work with empty and large result sets.
- Tests exercise both administrator success paths and customer denial paths.
