# Plan 10: Test automation and release checks

## Goal

Make the customer journey reproducible in automated checks and prevent security, data-integrity, and UI regressions from returning.

## Current verification

- Frontend: Jest and React Testing Library in `foodify_frontend`; a customer journey test covers menu, cart, COD, orders, addresses, profile, and mobile navigation.
- Backend: Django/DRF tests in `foodify_backend/djangoauthapi/food/tests.py` and `account/tests.py`.
- QA API audit: `foodify_backend/djangoauthapi/qa_customer_verify.py` uses an isolated `.qa` database and mocked Stripe calls; its JSON result is in `.qa/customer-api-results.json`.
- Latest verified run: frontend 17 suites/36 tests passed; backend 34 tests passed; Django system checks and migration-drift checks passed; isolated API audit 78/78 checks passed; production frontend build succeeded.
- Commands: `react-scripts test --watchAll=false --runInBand --cacheDirectory .jest-cache`; `manage.py test`; `manage.py check`; `manage.py makemigrations --check --dry-run`; and `qa_customer_verify.py` from the backend directory.
- The frontend API origin is configurable with `REACT_APP_API_BASE_URL` and defaults to `http://127.0.0.1:8000`. This allows the browser flow to use the disposable QA database on a separate port without touching the developer database.
- A Selenium browser runner is available at [`qa_customer_browser.py`](../../foodify_backend/djangoauthapi/qa_customer_browser.py). It registers a unique customer, signs in, saves an address, adds the seeded QA Dhokla item, checks out with COD, verifies customer order history and the corresponding admin order row, checks keyboard focus and accessible control names, checks horizontal overflow at phone/tablet/desktop sizes for both customer and admin order screens, and saves screenshots plus JSON results in `.qa/browser-review/`. Its temporary admin account is created directly in the disposable QA database with a random password.
- A driver-free Edge DevTools runner is available at [`qa_customer_cdp.mjs`](../../foodify_frontend/qa_customer_cdp.mjs). It runs the same isolated flow using the installed Edge binary and the frontend's existing `ws` package, so it does not need Selenium Manager or a downloaded EdgeDriver. It also verifies customer/admin empty and failed-request states, keyboard focus, labels, and viewport overflow.
- Run the browser review against the isolated QA database in three terminals. From `foodify_backend/djangoauthapi`, run `..\myenv\Scripts\python.exe manage.py migrate --settings=qa_customer_settings`, then `..\myenv\Scripts\python.exe qa_customer_seed.py`, then `..\myenv\Scripts\python.exe manage.py runserver 127.0.0.1:8001 --settings=qa_customer_settings --noreload`. From `foodify_frontend`, set `$env:REACT_APP_API_BASE_URL='http://127.0.0.1:8001'`, `$env:PORT='3001'`, and `$env:HOST='127.0.0.1'`, then run `npm start`. In a third terminal from the backend directory, set `$env:FOODIFY_QA_FRONTEND_URL='http://127.0.0.1:3001'` and run `..\myenv\Scripts\python.exe qa_customer_browser.py` if Selenium Manager can resolve the Edge driver or `msedgedriver` is on `PATH`. With both services running, the driver-free alternative is `node qa_customer_cdp.mjs` from `foodify_frontend`.
- Browser review passed with Edge CDP on 2026-10-17: registration → login → saved address → COD checkout → customer order history → admin order visibility. Customer and admin order pages had no horizontal overflow at 390×844, 768×1024, or 1440×1000; both had zero unnamed controls; customer keyboard focus was visible. The run checked customer/admin empty and failed-request states. Selenium's EdgeDriver download is still unavailable through DNS, but it is no longer a release blocker because the CDP runner uses the installed Edge directly.
- Final evidence: [`results.json`](../../foodify_backend/djangoauthapi/.qa/browser-review/20261017T161814Z-cdp/results.json); customer [phone](../../foodify_backend/djangoauthapi/.qa/browser-review/20261017T161814Z-cdp/customer-order-phone.png), [tablet](../../foodify_backend/djangoauthapi/.qa/browser-review/20261017T161814Z-cdp/customer-order-tablet.png), and [desktop](../../foodify_backend/djangoauthapi/.qa/browser-review/20261017T161814Z-cdp/customer-order-desktop.png); admin [phone](../../foodify_backend/djangoauthapi/.qa/browser-review/20261017T161814Z-cdp/admin-orders-phone.png), [tablet](../../foodify_backend/djangoauthapi/.qa/browser-review/20261017T161814Z-cdp/admin-orders-tablet.png), and [desktop](../../foodify_backend/djangoauthapi/.qa/browser-review/20261017T161814Z-cdp/admin-orders-desktop.png).

## Work plan

1. Keep test data isolated from the developer database and never require live payment credentials.
2. Add regression tests for every failed audit check, especially alternate order endpoints and cross-user access.
3. Run the Selenium frontend-to-backend flow against the isolated QA database; it covers registration, sign-in, menu, cart, address, checkout, COD payment, and order history.
4. Add visual checks at fixed viewport sizes and capture failures as reviewable screenshots.
5. Run frontend tests, backend tests, API audit, system checks, and production build in a documented sequence.
6. Treat any failing security or order-integrity check as a release blocker; track flaky tests and warnings separately.

## Definition of done

- All automated suites pass from a clean local setup.
- No cross-user access or unauthorized status change is possible through any route alias.
- Customer-visible totals, addresses, and all order lines agree between UI and API.
- A fresh browser run confirms responsive layout and core keyboard interactions.
- Production build completes successfully, with dependency and lint warnings reviewed.

## Execution status

The automated API, backend, frontend, system-check, migration-drift, production-build, and Edge browser gates pass. The isolated browser flow, responsive screenshots, keyboard/accessibility checks, and customer/admin empty/error states are recorded in [Plan 11](plan-11-gap-closure-roadmap.md).
