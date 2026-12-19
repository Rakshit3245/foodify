# Plan 13 — API query performance and indexing

## Goal

Keep the high-traffic customer cart and order endpoints efficient as Foodify's local MVP grows, while measuring query counts and documenting what still limits scale.

## Audit findings

- The configured Django database is SQLite. Local test performance does not establish production latency under other databases or real traffic.
- Django already creates indexes for primary keys, foreign keys, one-to-one relationships, and unique fields. Before this plan, there were no composite indexes for active customer carts or recent customer orders.
- The order serializer performed per-order relation reads for order items and images. The order list endpoints did not consistently prefetch those rows.
- Reading a cart recalculated and saved every active cart item, and fetched each related menu separately.
- Menu and category lists and admin order lists return all matching rows. Menu substring search uses `icontains`, which a standard B-tree index does not accelerate.
- There is no representative production database, request-latency benchmark, response cache, or load test configured in the repository.

## Implemented

- Add composite indexes for active carts by customer, recent orders, recent customer orders, and recent support requests.
- Load order payment, legacy cart/menu, and order-item/menu relations in a bounded number of queries for order list/detail and status responses.
- Recalculate cart totals with one related-row query and bulk-update only changed totals; serialize those loaded rows without a second read.
- Add regression tests that assert the customer order list stays at two SQL queries for multiple orders and cart reads do not issue per-item writes.

## Remaining scale work

- Add pagination to growing menu and admin order lists without breaking current clients.
- Choose a production database and evaluate database-specific search indexing for `icontains` (for example, PostgreSQL trigram search if PostgreSQL is selected).
- Measure request latency and throughput against a representative production database and dataset before setting an API performance target.
- Consider caching only after measuring repeated read patterns and defining invalidation behavior for menu availability, prices, and orders.

## Verification

- [x] Backend API test suite passes.
- [x] Customer order list query count remains bounded as order count grows.
- [x] Cart GET query count does not grow with active cart item count when totals are current.
- [x] Django migration state matches model indexes.
- [ ] Representative production-database latency/load benchmark recorded.

Latest verification: all 36 backend tests passed. SQLite `EXPLAIN QUERY PLAN` confirmed the customer-cart composite index, customer-order composite index, and recent-order/support indexes are selected. The additive index migration is applied to the local application database. No real traffic or production-database latency benchmark has been run.
