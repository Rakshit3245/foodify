# Foodify test results — 31 October 2026

- Frontend: 18 suites, 58 tests passed. Used --cacheDirectory .jest-cache-20261031 after the default temporary cache hit a Windows EPERM error.
- Backend: 61 tests passed against the isolated QA settings/test database.
- API audit: 78 checks passed; Stripe calls mocked, no live charges.
- Django system checks: passed.
- Migration drift: no changes detected.
- Production build: succeeded in foodify_frontend/build-test-20261031.
- Edge browser journey: failed one final assertion. Registration, recovery/reset, login, profile/address, favorites, COD checkout, order history/support/cancellation, logout and admin order visibility ran. All 36 page viewport checks recorded no horizontal overflow. Customer/admin unnamed-control checks returned no gaps. Assistant layout checks passed at six sizes; 18/19 answer checks passed.

## Finding requiring investigation

The browser test increases QA Dhokla quantity to 2 and decreases it to 1, waiting for the input to show each value. The resulting order #47 nevertheless contained QA Dhokla x 2, subtotal 180.00, delivery 30.00, tax 32.40, total 242.40. The assistant accurately reported the stored total. The browser test expected 136.20 for one item and therefore failed. This may be an asynchronous cart-update race or runner synchronization problem; the root cause was not established. Do not consider the full browser gate passed.

Evidence: ../foodify_backend/djangoauthapi/.qa/browser-review/20261031T143133Z-cdp/results.json
API evidence: ../foodify_backend/djangoauthapi/.qa/customer-api-results.json

## Warnings

Python-dotenv reports invalid statements at .env lines 9 and 10. Frontend tooling reports outdated caniuse-lite, an undeclared Babel dependency, and dev-server deprecations. Passing frontend tests also emit React act() and jsdom navigation warnings.

Temporary QA servers were stopped. Application source was not changed. The developer database was only read for catalog seeding; test writes used the QA database.
