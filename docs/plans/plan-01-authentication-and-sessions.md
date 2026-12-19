# Plan 1: Authentication and sessions

## Goal
[plan-11-gap-closure-roadmap.md](plan-11-gap-closure-roadmap.md)
Let customers register, sign in, maintain a valid session, change their password, and sign out. Keep customer and administrator access separate.

## Current project areas

- Frontend: `foodify_frontend/src/Component/[plan-09-ui-ux-accessibility.md](plan-09-ui-ux-accessibility.md)Register`, `Login`, `Navbar`, and `App.js`.
- Backend: `foodify_backend/djangoauthapi/account/views.py`, `serializers.py`, `urls.py`; JWT configuration in `djangoauthapi/settings.py`.
- APIs: `/api/user/register/`, `/login/`, `/logout/`, and `/changepasssword/`.

## Work plan

1. Define registration, login, token refresh, logout, and password-change request and response contracts.
2. Validate required fields, email format, password rules, duplicate accounts, and role assignment on the server.
3. Use one documented token lifecycle in the frontend; clear all session tokens and customer-only state on logout.
4. Register and configure JWT blacklist support if refresh-token revocation remains the logout design.
5. Route customers and administrators using trusted server-side role checks, with a useful loading state while identity is resolved.

## Acceptance checks

- Invalid and duplicate registration is rejected with field-level errors; public registration cannot create an administrator.
- Valid login opens the customer experience; invalid credentials show a recoverable message.
- Expired or invalid access tokens cannot reach private APIs.
- Logout revokes the refresh token and clears local session state; the current API audit observed HTTP 400 on logout.
- Password mismatch is rejected, and a successful password change permits a fresh login.
- Customer and administrator route access is verified with both UI and API tests.
