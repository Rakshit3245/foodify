# Catalog image and phone overflow fixes

## Changes

- Home cards, category cards, and item details use a shared MenuImage component. Missing photos use the local Foodify logo; failed remote photos fall back once without retry loops. Fully qualified URLs and local paths are preserved, while relative Cloudinary paths receive the cloud base URL.
- Category wrapper uses available parent width instead of 90vw. Category buttons explicitly wrap, with safe shrinking and bounded widths even when external Bootstrap CSS does not load. No page-level overflow clipping was added.
- Browser runner waits for images to finish loading, includes a 320-pixel catalog viewport, and now asserts that every recorded page viewport has no horizontal overflow.

## Verification

- Frontend: 19 suites / 70 tests passed, including six new MenuImage tests for missing photos, relative/absolute/local sources, failed loads, repeat errors, and changing the source after failure.
- Production build: passed in foodify_frontend/build-catalog-fix.
- Full isolated Edge journey: PASS. Registration, recovery/reset, login, profile/address, favorites, quantity changes, COD checkout, order history, support/cancellation, logout, and admin visibility completed.
- 37 viewport checks: zero horizontal overflow, including catalog widths 320, 390, 768 and 1440.
- Customer image and unnamed-control checks: zero failures.
- Assistant: 19/19 answer checks passed, with layout and keyboard checks passing.
- Cart/checkout/history: one QA Dhokla, total 136.20.
- Catalog 320-pixel and desktop screenshots visually inspected.

Evidence: ../foodify_backend/djangoauthapi/.qa/browser-review/20261219T080756Z-cdp/results.json
Screenshots: ../foodify_backend/djangoauthapi/.qa/browser-review/20261219T080756Z-cdp/food-catalog-small-phone.png and food-catalog-desktop.png
Logs: ../foodify_frontend/test-catalog-fix.log and ../foodify_frontend/browser-catalog-fix.log

Modern Web Guidance css-layout informed intrinsic parent sizing, shrinkable flex items and wrapping rather than hiding overflow. Existing tooling/environment warnings remain outside this fix. Browser writes used the isolated QA database, no live payments were made, and QA servers were stopped after verification. This is emulated viewport testing, not physical-device verification. Remote photo availability is external; the local fallback handles unavailable images.
