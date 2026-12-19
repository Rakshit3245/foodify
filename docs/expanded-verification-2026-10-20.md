# Expanded verification — 20 October 2026

## Current verdict

**Not production-ready.** The broader verification found seven failing boundary scenarios. The normal customer journey and repaired UI still pass, but that is not proof that every input, retry, payment-state transition or deployment condition is safe.

This is finite, risk-based verification. Exhaustive testing of every possible browser, input, race, provider failure and production environment is not achievable. All tests here used disposable data or a test database; provider behavior was mocked where stated. No real payments were made.

## Results and evidence

- Added **18 boundary tests: 11 passed, 7 failed**. [Tests](../foodify_backend/djangoauthapi/food/test_edge_cases.py), [detailed results](../foodify_backend/djangoauthapi/.qa/edge-case-tests.log).
- Ran the full backend suite: **54 tests, 47 passed, 7 failed**. All 36 previously existing tests still passed. [Full log](../foodify_backend/djangoauthapi/.qa/full-expanded-tests.log).
- **Chrome real-browser journey passed**, including account recovery and the prior customer scenarios. [Chrome report](../foodify_backend/djangoauthapi/.qa/browser-review/20261020T132542Z-cdp/results.json).
- **Edge real-browser journey passed** with the same expanded workflow. [Edge report](../foodify_backend/djangoauthapi/.qa/browser-review/20261020T132701Z-cdp/results.json).
- Each browser run includes 36 page/viewport checks, six assistant layouts, 19 assistant answer/state checks, and the mobile catalog Add interaction. Browser runs are headless, with mobile viewport emulation; they are not physical-device tests.
- Password recovery request, mismatch, valid reset, used-token rejection and subsequent login passed. The valid token was generated for the disposable QA account; external inbox delivery is **not** verified. QA settings now explicitly select the console email backend.
- The earlier same-day frontend suite passed 58 tests and the build passed. Application frontend code did not change during this expanded verification; those checks were not rerun merely for harness changes.
- Django's deployment check on the application's configured settings reported **six warnings**. [Deployment log](../foodify_backend/djangoauthapi/.qa/application-deploy-check.log). These are local configured settings, not an inspection of any remote deployment.

## Confirmed release blockers

| # | Scenario and reproduction | Observed result | Required behavior |
|---|---|---|---|
| 1 | Create order → cancel it → POST COD payment | HTTP 201 accepts payment selection for the Cancelled order | Reject payment initiation for a cancelled order without mutating payment/cart state |
| 2 | Existing Completed Stripe payment → POST COD for same order | Payment becomes Pending/COD | Preserve completed payment; reject or return its immutable completed result |
| 3 | Existing Completed Stripe payment → POST Stripe again | Calls the mocked provider to create another checkout and overwrites local payment state | Do not initiate another charge for an already-paid order |
| 4 | Completed payment → cancellation callback with a simulated stale unpaid provider response | Completed becomes Failed | Completed must be a terminal payment state; stale callbacks must not downgrade it |
| 5 | Checkout one unit → add another unit of the same dish → complete COD payment | Both units disappear from active cart; expected one extra unit | Consume only the quantities captured in the order, once; preserve subsequent additions |
| 6 | POST a JSON array to cart creation | HTTP 500 | Validate request shape and return controlled 4xx |
| 7 | POST quantity `10**30` to cart creation | HTTP 500 | Enforce quantity/amount bounds before arithmetic/database writes and return 4xx |

These are retained as failing regression tests, not skipped or weakened. No application fixes for these newly discovered backend defects were included in this verification task. The third case proves an attempted new checkout API call with a mocked provider, not a real duplicate charge. The fourth case deliberately simulates a stale/out-of-order provider result.

Relevant implementation: payment initiation, callback handlers and `complete_order_cart` in `food/views.py`; cart input validation in the same file. Payment fixes should include atomic state transitions and retry/replay behavior. Quantity consumption needs an idempotent per-order approach, not a decrement repeated on every callback.

## Coverage matrix

| Area | Verified | Remaining limits |
|---|---|---|
| Account lifecycle | Registration/login/logout; profile edits; reset mismatch, valid token, reuse rejection; expired token tests | Real reset email delivery, abuse/rate limiting, all session-refresh interactions |
| Authentication/ownership | Invalid and expired JWTs rejected on private routes; customer cannot read staff lists; cross-customer orders/addresses/cart cases in existing tests | Not a full penetration test or authorization audit of every future endpoint |
| Catalog | Existing availability/category tests; live browsing; mobile Add; card containment and screenshots | Full keyboard/screen-reader audit, every category/data combination, physical touch devices |
| Addresses | Create/select in browser; ownership, update/delete in existing tests; deleted-address checkout rejected; order snapshot survives changes | Every geographic format and operational delivery boundary |
| Favorites | Repeated adds idempotent; delete/redelete behavior; browser save/remove | Account-specific cache still remains on logout; cross-account presentation requires a targeted test |
| Cart | Standard add/update/remove; invalid quantity variants rejected; unavailable items covered | Two malformed/boundary input failures and same-item post-checkout quantity loss remain |
| Checkout | Same key returns one order; another customer's key cannot disclose order; address/menu snapshot stable | Concurrent requests across workers/production databases, distinct-key duplicate orders, crash/restart behavior |
| Payments | Existing amount/currency/unpaid callback tests; replay yields one history record; provider outage preserves recoverability | Four new payment-state failures; hosted Stripe checkout, real webhook delivery/retries, refunds and reconciliation |
| Orders/support | Normal history, cancellation, support submission, admin visibility; empty/oversized support messages rejected | Real support handling/replies, fulfillment operations, concurrent cancellation/payment races |
| Chatbot | Own-order answers, error recovery, signed-out access, updated Cancelled state, keyboard and responsive layouts | Arbitrary natural language is unsupported; transcript/session transitions and all phrasing variations not exhaustively tested |
| Notifications | Existing mocked delivery/idempotency/retry tests; recovery request UI | External email/SMS providers, spam filtering and actual inbox delivery |
| Browsers/devices | Installed Chrome and Edge, desktop/tablet/phone emulated dimensions | Firefox not installed at checked path; Safari/iOS and physical Android/iOS not available |
| Performance/reliability | Existing bounded SQL query tests | Production load, p95/p99 latency, soak tests, large data, connection failures, backups/restore and failover |
| Deployment | Django deployment check and settings review | Actual HTTPS/proxy/cloud infrastructure, monitoring, secrets management, backups and production launch configuration |

## Deployment findings

The configured application check warns about DEBUG enabled, secret-key quality, no configured HSTS, no SSL redirect, and insecure session/CSRF cookie settings. Code inspection also shows permissive CORS settings. Local-development defaults are not evidence that a remote deployment is vulnerable, but these must be resolved or explicitly handled by the actual deployment configuration before launch. Secret values were not printed or changed.

## Reproduction commands

From `foodify_backend/djangoauthapi`:

```powershell
..\myenv\Scripts\python.exe manage.py test food.test_edge_cases --settings=qa_customer_settings --verbosity 2
..\myenv\Scripts\python.exe manage.py test --settings=qa_customer_settings
..\myenv\Scripts\python.exe manage.py check --deploy
```

With the isolated QA services running on ports 8001 and 3001, from `foodify_frontend`:

```powershell
node qa_customer_cdp.mjs
$env:EDGE_BINARY='C:\Program Files\Google\Chrome\Application\chrome.exe'
$env:FOODIFY_QA_CDP_PORT='9231'
node qa_customer_cdp.mjs
```

The `EDGE_BINARY` override is an existing runner parameter; the JSON report now records the actual executable used. The QA backend must run `qa_customer_settings`, never the application database. Browser assertions do not imply the separate boundary test suite is green.

## Recommended completion order

1. Fix payment-state regressions and cancelled-order payment initiation, retaining the failing tests.
2. Fix idempotent cart-quantity consumption and input bounds/body validation.
3. Re-run the 54 backend tests, frontend tests and both browser journeys.
4. Add controlled concurrency tests on the intended production database, then exercise hosted Stripe test payments/webhooks and real email delivery.
5. Complete production settings, physical-device/browser checks, load testing, monitoring and backup-restore verification before launch.
