# Plan 6: Orders and delivery

## Goal

Give customers a complete private order history and give administrators a controlled way to update fulfillment status.

## Current project areas

- Frontend: `foodify_frontend/src/Component/Order` and `AdminOrder`.
- Backend: `foodify_backend/djangoauthapi/food/views.py`, `serializers.py`, `models.py`, and `urls.py`.
- APIs include customer order history/detail, `/food/orderlist/`, and `/food/orders/<id>/change-status/`.

## Work plan

1. Return all order lines, address snapshot, totals, payment state, timestamps, and status in customer history.
2. Enforce owner-or-admin access on every order read and mutation.
3. Allow only authorized administrators to transition delivery status through one status endpoint.
4. Remove or harden legacy create/update/delete routes so they cannot bypass ownership or status checks.
5. Present current, delivered, and cancelled orders with useful empty, loading, and retry states.

## Acceptance checks

- A customer sees their own orders and cannot view or alter another customer’s order.
- A customer cannot mark an order delivered or transfer it to another user.
- The current audit found `/food/orders/update/<id>/` returned HTTP 200 for both prohibited changes; this path must be covered by regression tests.
- Admin status changes are validated and reflected in the customer order view.
- Multi-item order history remains complete after cart rows are no longer active.
