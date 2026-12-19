# Cart quantity and checkout fix

## Changes

Cart quantity edits and removal now run one operation at a time. Displayed quantities remain server-confirmed. Checkout and further cart writes stay disabled until both the save and authoritative cart refresh finish. Checkout also locks cart mutations while order creation is pending. A failed write or refresh blocks checkout and offers Refresh cart; only a successful reload clears that block. Late older cart reads cannot overwrite newer state. Quantity writes send only Quantity; prices remain server-calculated.

## Regression coverage

Six new tests cover rapid repeated quantity actions with delayed save/refresh and immediate checkout, failed saves with refresh recovery, failed post-save reads, deletion during checkout attempts, cart writes during order creation, and stale initial responses under StrictMode. The quantity round-trip asserts one order item and a total of 136.20.

Full frontend suite: 18 suites / 64 tests passed.
Production build: passed (foodify_frontend/build-cart-fix).

## Full browser journey

The isolated Edge run completed registration, password recovery/reset, login, profile/address, favorites, quantity increase/decrease, checkout, COD, history, support, cancellation, logout, and admin order visibility. Cart, persisted checkout order and customer order history agreed on QA Dhokla x 1 and total 136.20. All 19 assistant answer checks passed. Cart phone screenshot inspected.

The overall browser gate remains FAILED for separate catalog findings: broken Cloudinary images on home and food-catalog, plus horizontal overflow on the food-catalog phone viewport. 35/36 page viewport observations had no horizontal overflow. These findings were not hidden or bypassed, and no catalog changes were included in this cart fix.

Browser evidence: ../foodify_backend/djangoauthapi/.qa/browser-review/20261219T080202Z-cdp/results.json
Frontend test log: ../foodify_frontend/test-cart-fix.log
Browser log: ../foodify_frontend/browser-cart-fix.log

All browser writes used the disposable QA database; no live payment was made. Temporary QA servers were stopped after verification. Production concurrency across multiple tabs/devices remains outside this single-page fix.
