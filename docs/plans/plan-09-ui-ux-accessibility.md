# Plan 9: UI, UX, and accessibility

## Goal

Make customer and admin screens consistent, responsive, accessible, and clear when data is loading or an action fails.

## Scope

- Customer routes: home, catalog, item detail, cart, checkout/payment, order history, login/register, profile, and addresses.
- Admin routes: dashboard, menu/category management, customers, and order management.
- Shared navigation, footer, forms, tables, empty states, and error feedback.

## Work plan

1. Create a route inventory and review every screen at phone, tablet, and desktop widths.
2. Check page hierarchy, spacing, contrast, typography, card overflow, sticky/fixed elements, and touch target sizes.
3. Use semantic headings, labels, buttons, focus states, keyboard navigation, and announced form errors.
4. Ensure network errors and empty data states provide visible next steps.
5. Keep layout rules shared where possible and remove duplicated or conflicting CSS after visual verification.

## Acceptance checks

- No horizontal overflow or clipped action on supported viewport widths.
- Forms and dialogs can be completed by keyboard; every field has a programmatic label.
- Loading, empty, success, and failure states are visually distinct.
- Menu, cart, order, and admin tables remain readable at mobile widths.
- Review actual browser screenshots at agreed viewport sizes; component tests alone do not prove visual layout.
