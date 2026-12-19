# Plan 7: Customer profile and addresses

## Goal

Let customers review and maintain their account information and saved delivery addresses, then use an address during checkout.

## Current project areas

- Frontend: `foodify_frontend/src/Component/Profile/Profile.js` and `Location.js`.
- Backend: `foodify_backend/djangoauthapi/account/models.py`, `views.py`, `serializers.py`, and `urls.py`.
- APIs include `/api/user/Profile/` and `/api/user/addresses/` create, update, and delete routes.

## Work plan

1. Decide which profile fields customers may edit and provide an explicit save/cancel state.
2. Associate labels with form fields and validate address, postal code, and required values accessibly.
3. Show server errors and success feedback in the page; avoid silent console-only failures and blocking browser alerts.
4. Make address selection visible and usable by keyboard and touch.
5. Connect the selected address to checkout and the durable order snapshot.

## Acceptance checks

- Address CRUD is private to the signed-in owner; cross-user access is rejected.
- Empty or invalid input shows a clear field-level message.
- Add, select, update, and delete have visible results and handle network errors.
- Profile edit controls are functional or are clearly presented as read-only.
- A selected address survives checkout and appears in order details.
