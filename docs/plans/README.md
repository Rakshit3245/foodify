# Feature plans

The numbered files are ordered by the customer journey, followed by admin operations and cross-cutting quality work. Each plan can be implemented and reviewed separately. Plans 3–6 depend on authenticated customer identity; checkout and payments also depend on the saved-cart and order behavior described in earlier plans.

Use [Plan 11 — Gap closure roadmap](plan-11-gap-closure-roadmap.md) as the implementation sequence across these feature plans.

## Suggested sequence

1. Authentication and sessions
2. Menu and catalog
3. Shopping cart
4. Customer profile and addresses
5. Checkout
6. Orders and delivery
7. Payments
8. Admin operations
9. UI, UX, and accessibility
10. Test automation and release checks
11. Customer help assistant
12. API query performance and indexing

Prioritize authorization and order-data integrity issues before visual polish. Keep API and UI acceptance criteria together so the customer flow is verified end to end.
