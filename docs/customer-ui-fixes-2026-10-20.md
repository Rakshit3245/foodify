# Customer UI fixes and retest — 20 October 2026

## Result

All five main findings from the earlier customer review are fixed and retested. The tested local customer experience is usable across the reviewed phone, tablet and desktop sizes. This does not replace physical-device testing or payment/email provider verification.

## Completed steps

1. **Catalog clipping:** removed the conflicting duplicate card styles in `Component/Food/Items.css`; both catalog routes now use the responsive stylesheet in `Component/Items/Items.css`. Content-driven heights keep names, prices and buttons inside cards. Browser geometry checks pass at 390, 768 and 1440 pixels wide. An actual pointer click on Add at phone width successfully reached the cart.
2. **Cart images:** absent images use the Foodify logo; image load failures also fall back to the logo. A component regression test covers both cases, and the real browser confirms the no-image dish renders successfully.
3. **Accessible controls:** cart removal and address deletion have descriptive labels; address selection has a descriptive name and associated visible label. The customer-page scan records no unnamed controls. This is a focused check, not a full accessibility certification.
4. **Profile address confusion:** removed the duplicate read-only address fields. One clearly titled Delivery addresses section manages saved addresses. Profile editing still saves and survives reload; a component regression test checks identity and saved-address management together.
5. **Discount clarity:** cart and payment describe savings as already included; payment labels the subtotal as after discount. Calculation is unchanged: 90.00 subtotal + 30.00 shipping + 16.20 GST = 136.20 total.

## Fresh verification

- **58/58 frontend tests**, all 18 suites passed.
- Production build compiled successfully.
- Real headless Edge customer journey passed against the isolated QA database with disposable accounts.
- Registration/login, profile save/reload, saved address, favorite save/remove, cart quantity changes, checkout, COD, order history, support submission, cancellation, logout and admin order visibility passed.
- **19 chatbot answer/state checks**, including fetching Cancelled after cancellation, plus six chatbot viewport checks passed.
- **33 page/viewport checks** recorded no horizontal overflow. Catalog title/price/button bounds were separately checked, so this run does not rely on overflow alone.
- Mobile catalog Add was clicked by pointer coordinates after checking its center was unobstructed; cart removal then returned to the empty state.
- Screenshots inspected for catalog phone/desktop, cart, profile, payment and mobile Add interaction.
- Backend behavior was unchanged. Earlier same-day checks passed 36 backend tests and 78 API audit checks; they were not rerun for these frontend-only fixes.

Evidence: [browser report](../foodify_backend/djangoauthapi/.qa/browser-review/20261020T131213Z-cdp/results.json), [mobile catalog](../foodify_backend/djangoauthapi/.qa/browser-review/20261020T131213Z-cdp/food-catalog-phone.png), [desktop catalog](../foodify_backend/djangoauthapi/.qa/browser-review/20261020T131213Z-cdp/food-catalog-desktop.png), [cart](../foodify_backend/djangoauthapi/.qa/browser-review/20261020T131213Z-cdp/cart-phone.png), [profile](../foodify_backend/djangoauthapi/.qa/browser-review/20261020T131213Z-cdp/profile-phone.png), [payment](../foodify_backend/djangoauthapi/.qa/browser-review/20261020T131213Z-cdp/payment-phone.png), [mobile Add interaction](../foodify_backend/djangoauthapi/.qa/browser-review/20261020T131213Z-cdp/catalog-add-action-phone.png).

## Updated customer-experience feedback

Customers can now see the food name, price and purchase actions on a phone. Missing images no longer produce broken-image placeholders. Profile management is shorter and clearer, and the total is easier to reconcile with its component charges. The tested journey can complete without the previous catalog obstruction.

Further improvements, separate from the five repaired issues:

- Make Favorites directly discoverable in navigation and add customer search when needed.
- Consider more compact cards and a visible checkout summary to reduce phone scrolling.
- Show discounted catalog prices consistently with the cart, and use consistent currency formatting.
- Clear or scope the favorite cache by customer on logout; its key still remains in local storage.
- Use an explicit final action label such as Place COD order and add cancellation confirmation.
- Add support request status/replies when an operational support workflow is defined.

Before launch, verify physical phones/Safari, hosted Stripe test checkout, actual email delivery/password reset, production configuration and realistic load. Existing dependency warnings remain. No real payments were made in this retest.
