from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import patch

from django.urls import reverse
from django.test import override_settings
from django.core import mail
from rest_framework.test import APITestCase

from account.models import Address, User
from food.models import Cart, Category, Favorite, Menu, Order, OrderItem, OrderNotification, Payment, PaymentHistory


class FoodApiTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="user@example.com",
            name="Regular User",
            password="Pass12345",
            phone_number="9000000001",
            role="user",
        )
        self.admin = User.objects.create_user(
            email="admin@example.com",
            name="Admin User",
            password="Pass12345",
            phone_number="9000000002",
            role="admin",
        )
        self.admin.is_admin = True
        self.admin.save(update_fields=["is_admin"])
        self.category = Category.objects.create(Name="Gujarati")
        self.menu = Menu.objects.create(
            CategoryName=self.category,
            foodname="Dhokla",
            Description="Fresh dhokla",
            Price=Decimal("100.00"),
        )
        self.address = Address.objects.create(
            user=self.user,
            address="1 Main Street",
            country="India",
            state="Gujarat",
            city="Ahmedabad",
            pincode="380001",
        )

    def authenticate(self, user):
        self.client.force_authenticate(user=user)

    def test_login_and_profile(self):
        response = self.client.post(
            reverse("login"),
            {"email": self.user.email, "password": "Pass12345"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.authenticate(self.user)
        profile = self.client.get(reverse("Profile"))
        self.assertEqual(profile.status_code, 200)
        self.assertEqual(profile.data["user"]["email"], self.user.email)

    def test_address_is_private_to_authenticated_user(self):
        self.authenticate(self.user)
        created = self.client.post(
            "/api/user/addresses/create/",
            {"address": "1 Main Street", "city": "Ahmedabad", "pincode": "380001"},
            format="json",
        )
        self.assertEqual(created.status_code, 201)
        listed = self.client.get("/api/user/addresses/")
        self.assertEqual(listed.status_code, 200)
        self.assertEqual(len(listed.data), 2)
        self.assertEqual(Address.objects.filter(user=self.user).count(), 2)

    def test_admin_can_toggle_menu_availability(self):
        self.authenticate(self.admin)
        response = self.client.put(f"/food/menu/{self.menu.pk}/", {
            "CategoryName": self.category.Name,
            "foodname": self.menu.foodname,
            "Description": self.menu.Description,
            "Price": str(self.menu.Price),
            "Discount": str(self.menu.Discount),
            "IsAvailable": False,
        }, format="json")
        self.assertEqual(response.status_code, 200)
        self.menu.refresh_from_db()
        self.assertFalse(self.menu.IsAvailable)

    def test_menu_is_public_but_mutations_are_admin_only(self):
        self.assertEqual(self.client.get("/food/menu/").status_code, 200)
        self.authenticate(self.user)
        denied = self.client.post(
            "/food/menu/create/",
            {"CategoryName": "Punjabi", "foodname": "Samosa", "Description": "Hot", "Price": "50", "Discount": "0"},
            format="json",
        )
        self.assertEqual(denied.status_code, 403)
        self.authenticate(self.admin)
        created = self.client.post(
            "/food/menu/create/",
            {"CategoryName": "Punjabi", "foodname": "Samosa", "Description": "Hot", "Price": "50", "Discount": "0"},
            format="json",
        )
        self.assertEqual(created.status_code, 201)

    def test_cart_order_and_order_visibility(self):
        self.authenticate(self.user)
        added = self.client.post("/food/carts/", {"Menu": self.menu.pk, "Quantity": 2}, format="json")
        self.assertEqual(added.status_code, 201)
        cart_id = added.data["CartID"]
        updated = self.client.put(f"/food/carts/{cart_id}/", {"Quantity": 3}, format="json")
        self.assertEqual(updated.status_code, 200)
        order = self.client.post("/food/create_order/", {"address_id": self.address.pk}, format="json", HTTP_IDEMPOTENCY_KEY="checkout-test-1")
        self.assertEqual(order.status_code, 201)
        self.assertEqual(Decimal(order.data["Total"]), Decimal("384.00"))
        self.assertEqual(Decimal(order.data["Subtotal"]), Decimal("300.00"))
        self.assertEqual(Decimal(order.data["GST_amount"]), Decimal("54.00"))
        self.assertEqual(Order.objects.get(pk=order.data["OrderID"]).Total, Decimal("384.00"))
        self.assertEqual(self.client.get("/food/orders/").status_code, 200)
        self.assertEqual(len(order.data["items"]), 1)
        self.assertEqual(order.data["delivery_address"]["pincode"], "380001")
        repeated = self.client.post("/food/create_order/", {"address_id": self.address.pk}, format="json", HTTP_IDEMPOTENCY_KEY="checkout-test-1")
        self.assertEqual(repeated.status_code, 200)
        self.assertEqual(repeated.data["OrderID"], order.data["OrderID"])
        self.authenticate(User.objects.get(pk=self.admin.pk))
        self.assertEqual(self.client.get("/food/orderlist/").status_code, 200)
        self.authenticate(self.user)
        self.assertEqual(self.client.delete(f"/food/carts/{cart_id}/").status_code, 204)

    def test_customer_order_list_uses_a_fixed_number_of_queries(self):
        for index in range(4):
            order = Order.objects.create(UserID=self.user, Total=Decimal('148.00'))
            OrderItem.objects.create(Order=order, Menu=self.menu, Quantity=index + 1, FoodName='', UnitPrice=self.menu.Price, LineTotal=self.menu.Price * (index + 1))
            Payment.objects.create(Order=order, Total_amount=order.Total, PaymentMethod='COD')
        self.authenticate(self.user)

        with self.assertNumQueries(2):
            response = self.client.get('/food/orders/')

        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 4)
        self.assertEqual(response.data[0]['FoodName'], self.menu.foodname)

    def test_cart_read_only_recalculation_avoids_per_item_writes(self):
        cart = Cart.objects.create(User=self.user, Menu=self.menu, Quantity=2, Cart_Total=self.menu.Price * 2)
        self.authenticate(self.user)

        with self.assertNumQueries(1):
            response = self.client.get('/food/carts/')

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data[0]['CartID'], cart.pk)

    def test_order_status_requires_admin(self):
        cart = Cart.objects.create(User=self.user, Menu=self.menu, Quantity=1, Cart_Total=self.menu.Price)
        order = Order.objects.create(UserID=self.user, CartID=cart, Total=self.menu.Price)
        self.authenticate(self.user)
        denied = self.client.put(f"/food/orders/{order.pk}/change-status/", {"status": "Delivered"}, format="json")
        self.assertEqual(denied.status_code, 403)
        self.authenticate(self.admin)
        changed = self.client.put(f"/food/orders/{order.pk}/change-status/", {"status": "Confirmed"}, format="json")
        self.assertEqual(changed.status_code, 200)
        order.refresh_from_db()
        self.assertEqual(order.OrderStatus, "Confirmed")
        self.assertEqual(order.status_updated_by, self.admin)
        self.assertIsNotNone(order.status_updated_at)
        invalid_transition = self.client.put(f"/food/orders/{order.pk}/change-status/", {"status": "Delivered"}, format="json")
        self.assertEqual(invalid_transition.status_code, 409)

    def test_customer_can_cancel_only_own_pending_unpaid_order(self):
        cart = Cart.objects.create(User=self.user, Menu=self.menu, Quantity=1, Cart_Total=self.menu.Price)
        order = Order.objects.create(UserID=self.user, CartID=cart, Total=self.menu.Price)
        self.authenticate(self.user)
        cancelled = self.client.post(f"/food/orders/{order.pk}/cancel/")
        self.assertEqual(cancelled.status_code, 200)
        order.refresh_from_db()
        self.assertEqual(order.OrderStatus, Order.CANCELLED)
        self.assertEqual(order.status_updated_by, self.user)
        self.assertIsNotNone(order.status_updated_at)
        self.assertEqual(self.client.post(f"/food/orders/{order.pk}/cancel/").status_code, 409)

    def test_customer_cannot_cancel_other_or_paid_order(self):
        order = Order.objects.create(UserID=self.user, Total=Decimal("148.00"))
        Payment.objects.create(Order=order, Total_amount=order.Total, PaymentMethod="STRIPE", PaymentStatus=Payment.COMPLETED)
        other = User.objects.create_user(email="cancel-other@example.com", name="Other", password="Pass12345", phone_number="9000000091", role="user")
        self.authenticate(other)
        self.assertEqual(self.client.post(f"/food/orders/{order.pk}/cancel/").status_code, 404)
        self.authenticate(self.user)
        self.assertEqual(self.client.post(f"/food/orders/{order.pk}/cancel/").status_code, 409)

    def test_order_support_report_is_owner_scoped_and_admin_readable(self):
        order = Order.objects.create(UserID=self.user, Total=Decimal("148.00"))
        other = User.objects.create_user(email="support-other@example.com", name="Other", password="Pass12345", phone_number="9000000095", role="user")
        self.authenticate(other)
        self.assertEqual(self.client.post("/food/support/requests/", {"order_id": order.pk, "message": "Issue"}, format="json").status_code, 404)
        self.authenticate(self.user)
        created = self.client.post("/food/support/requests/", {"order_id": order.pk, "message": "Order arrived damaged"}, format="json")
        self.assertEqual(created.status_code, 201)
        self.assertEqual(self.client.get("/food/support/requests/").status_code, 403)
        self.authenticate(self.admin)
        listed = self.client.get("/food/support/requests/")
        self.assertEqual(listed.status_code, 200)
        self.assertEqual(listed.data[0]["message"], "Order arrived damaged")

    @override_settings(ORDER_EMAIL_NOTIFICATIONS_ENABLED=True, EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend", DEFAULT_FROM_EMAIL="orders@example.com")
    def test_checkout_sends_one_persisted_order_confirmation(self):
        Cart.objects.create(User=self.user, Menu=self.menu, Quantity=1, Cart_Total=self.menu.Price)
        self.authenticate(self.user)
        first = self.client.post("/food/create_order/", {"address_id": self.address.pk}, format="json", HTTP_IDEMPOTENCY_KEY="mail-checkout")
        retry = self.client.post("/food/create_order/", {"address_id": self.address.pk}, format="json", HTTP_IDEMPOTENCY_KEY="mail-checkout")
        self.assertEqual(first.status_code, 201)
        self.assertEqual(retry.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(OrderNotification.objects.filter(order_id=first.data["OrderID"], event_type="order-confirmation", state=OrderNotification.SENT).count(), 1)

    def test_favorites_are_private_idempotent_and_removable(self):
        self.authenticate(self.user)
        created = self.client.post("/food/favorites/", {"menu_id": self.menu.pk}, format="json")
        self.assertEqual(created.status_code, 201)
        repeated = self.client.post("/food/favorites/", {"menu_id": self.menu.pk}, format="json")
        self.assertEqual(repeated.status_code, 200)
        self.assertEqual(len(self.client.get("/food/favorites/").data), 1)
        other = User.objects.create_user(email="favorite-other@example.com", name="Other", password="Pass12345", phone_number="9000000096", role="user")
        self.authenticate(other)
        self.assertEqual(self.client.get("/food/favorites/").data, [])
        self.assertEqual(self.client.delete(f"/food/favorites/{self.menu.pk}/").status_code, 404)
        self.authenticate(self.user)
        self.assertEqual(self.client.delete(f"/food/favorites/{self.menu.pk}/").status_code, 204)

    @override_settings(ORDER_EMAIL_NOTIFICATIONS_ENABLED=True, EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend", DEFAULT_FROM_EMAIL="orders@example.com")
    def test_order_notifications_are_idempotent_and_failed_notifications_can_retry(self):
        from food.views import send_order_notification
        from unittest.mock import patch
        order = Order.objects.create(UserID=self.user, Total=Decimal("148.00"))
        first = send_order_notification(order, "order-confirmation", "Order received", "Thanks")
        second = send_order_notification(order, "order-confirmation", "Order received", "Thanks")
        self.assertEqual(first.pk, second.pk)
        self.assertEqual(first.state, OrderNotification.SENT)
        self.assertEqual(first.attempts, 1)
        with patch("food.views.send_mail", side_effect=RuntimeError("mail offline")):
            failed = send_order_notification(order, "payment-completed", "Payment", "Paid")
        self.assertEqual(failed.state, OrderNotification.FAILED)
        self.client.force_authenticate(user=self.user)
        self.assertEqual(self.client.post(f"/food/notifications/{failed.pk}/retry/").status_code, 403)
        self.client.force_authenticate(user=self.admin)
        retried = self.client.post(f"/food/notifications/{failed.pk}/retry/")
        self.assertEqual(retried.status_code, 200)
        failed.refresh_from_db()
        self.assertEqual(failed.state, OrderNotification.SENT)
        self.assertEqual(failed.attempts, 2)

    def test_category_search_and_cart_validation(self):
        self.assertEqual(self.client.get("/food/food/search/dhokla/").status_code, 200)
        self.authenticate(self.user)
        self.assertEqual(self.client.get("/food/categories/").status_code, 200)
        invalid = self.client.post("/food/carts/", {"Menu": self.menu.pk, "Quantity": 0}, format="json")
        self.assertEqual(invalid.status_code, 400)
        self.authenticate(self.admin)
        category = self.client.post("/food/categories/create/", {"Name": "South Indian"}, format="json")
        self.assertEqual(category.status_code, 201)

    def test_order_access_is_limited_to_owner_or_admin(self):
        cart = Cart.objects.create(User=self.user, Menu=self.menu, Quantity=1, Cart_Total=self.menu.Price)
        order = Order.objects.create(UserID=self.user, CartID=cart, Total=self.menu.Price)
        other_user = User.objects.create_user(
            email="other@example.com",
            name="Other User",
            password="Pass12345",
            phone_number="9000000003",
            role="user",
        )
        self.authenticate(other_user)
        self.assertEqual(self.client.get(f"/food/orders/update/{order.pk}/").status_code, 403)
        self.assertEqual(self.client.put(f"/food/orders/update/{order.pk}/", {"OrderStatus": "Delivered"}, format="json").status_code, 405)
        self.assertEqual(self.client.get("/food/orders/").data, [])

    def test_legacy_order_create_and_mutation_routes_are_disabled(self):
        self.authenticate(self.user)
        cart = Cart.objects.create(User=self.user, Menu=self.menu, Quantity=1, Cart_Total=self.menu.Price)
        other = User.objects.create_user(email="victim@example.com", name="Victim", password="Pass12345", phone_number="9000000013", role="user")
        victim_cart = Cart.objects.create(User=other, Menu=self.menu, Quantity=1, Cart_Total=self.menu.Price)
        self.assertEqual(self.client.post("/food/orders/create/", {"CartID": victim_cart.pk}, format="json").status_code, 405)
        order = Order.objects.create(UserID=self.user, CartID=cart, Total=self.menu.Price)
        self.assertEqual(self.client.put(f"/food/orders/update/{order.pk}/", {"UserID": other.pk, "OrderStatus": "Delivered"}, format="json").status_code, 405)
        self.assertEqual(self.client.delete(f"/food/orders/delete/{order.pk}/").status_code, 405)

    def test_fractional_quantity_and_missing_menu_are_client_errors(self):
        self.authenticate(self.user)
        self.assertEqual(self.client.post("/food/carts/", {"Menu": self.menu.pk, "Quantity": 1.5}, format="json").status_code, 400)
        self.assertEqual(self.client.post("/food/carts/", {"Menu": 999999, "Quantity": 1}, format="json").status_code, 404)

    def test_sold_out_items_cannot_be_added_or_checked_out(self):
        self.authenticate(self.user)
        self.menu.IsAvailable = False
        self.menu.save(update_fields=["IsAvailable"])
        self.assertEqual(self.client.post("/food/carts/", {"Menu": self.menu.pk, "Quantity": 1}, format="json").status_code, 409)
        self.assertEqual(self.client.post("/food/cart/items/", {"menu_ids": [self.menu.pk], "quantities": [1]}, format="json").status_code, 409)
        Cart.objects.create(User=self.user, Menu=self.menu, Quantity=1, Cart_Total=self.menu.Price)
        response = self.client.post("/food/create_order/", {"address_id": self.address.pk}, format="json")
        self.assertEqual(response.status_code, 409)

    @override_settings(DELIVERY_SERVICEABLE_PINCODES={"380001"})
    def test_checkout_rejects_unsupported_delivery_postcode(self):
        Cart.objects.create(User=self.user, Menu=self.menu, Quantity=1, Cart_Total=self.menu.Price)
        unsupported = Address.objects.create(user=self.user, address="Out of area", city="Other", pincode="999999")
        self.authenticate(self.user)
        response = self.client.post("/food/create_order/", {"address_id": unsupported.pk}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertIn("not available", response.data["error"])

    @override_settings(SHIPPING_CHARGE=Decimal("12.50"), GST_RATE=Decimal("5.00"))
    def test_configured_fees_and_tax_are_used_in_checkout(self):
        Cart.objects.create(User=self.user, Menu=self.menu, Quantity=1, Cart_Total=self.menu.Price)
        self.authenticate(self.user)
        response = self.client.post("/food/create_order/", {"address_id": self.address.pk}, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(Decimal(response.data["ShippingCharge"]), Decimal("12.50"))
        self.assertEqual(Decimal(response.data["GST_rate"]), Decimal("5.00"))
        self.assertEqual(Decimal(response.data["Total"]), Decimal("117.50"))

    def test_multi_item_order_snapshots_all_lines_and_address(self):
        other_menu = Menu.objects.create(CategoryName=self.category, foodname="Khandvi", Description="Fresh", Price=Decimal("50.00"), Discount=Decimal("10.00"))
        Cart.objects.create(User=self.user, Menu=self.menu, Quantity=2, Cart_Total=Decimal("200.00"))
        Cart.objects.create(User=self.user, Menu=other_menu, Quantity=1, Cart_Total=Decimal("45.00"))
        self.authenticate(self.user)
        response = self.client.post("/food/create_order/", {"address_id": self.address.pk}, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(len(response.data["items"]), 2)
        self.assertEqual({line["FoodName"] for line in response.data["items"]}, {"Dhokla", "Khandvi"})
        self.assertEqual(response.data["delivery_address"]["address"], "1 Main Street")
        self.address.address = "Changed after checkout"
        self.address.save()
        order = Order.objects.get(pk=response.data["OrderID"])
        self.assertEqual(order.delivery_address["address"], "1 Main Street")

    def test_checkout_rejects_another_customers_address(self):
        other = User.objects.create_user(email="other-address@example.com", name="Other", password="Pass12345", phone_number="9000000014", role="user")
        other_address = Address.objects.create(user=other, address="Private", pincode="100000")
        Cart.objects.create(User=self.user, Menu=self.menu, Quantity=1, Cart_Total=self.menu.Price)
        self.authenticate(self.user)
        response = self.client.post("/food/create_order/", {"address_id": other_address.pk}, format="json")
        self.assertEqual(response.status_code, 404)

    def test_registration_cannot_create_admin(self):
        response = self.client.post(
            "/api/user/register/",
            {
                "email": "new@example.com",
                "name": "New User",
                "password": "Pass12345",
                "password2": "Pass12345",
                "phone_number": "9000000004",
                "role": "admin",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(User.objects.get(email="new@example.com").role, "user")

    def test_cod_payment_is_created_for_owned_order(self):
        cart = Cart.objects.create(User=self.user, Menu=self.menu, Quantity=1, Cart_Total=self.menu.Price)
        order = Order.objects.create(UserID=self.user, CartID=cart, Total=self.menu.Price)
        self.authenticate(self.user)
        response = self.client.post(
            "/food/payments/",
            {"order_id": order.pk, "payment_method": "COD"},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        payment = Payment.objects.get(Order=order)
        self.assertEqual(payment.PaymentMethod, "COD")
        self.assertEqual(payment.Total_amount, Decimal("148.00"))
        self.assertEqual(Cart.objects.filter(User=self.user, is_active=True).count(), 0)
        self.assertEqual(Cart.objects.get(pk=cart.pk).Cart_Total, Decimal("100.00"))
        self.assertEqual(Order.objects.get(pk=order.pk).Total, Decimal("148.00"))
        retry = self.client.post("/food/payments/", {"order_id": order.pk, "payment_method": "COD"}, format="json")
        self.assertEqual(retry.status_code, 201)
        self.assertEqual(PaymentHistory.objects.filter(order=order).count(), 1)

    def test_discount_and_all_cart_rows_are_included_in_checkout_total(self):
        discounted = Menu.objects.create(
            CategoryName=self.category,
            foodname="Discounted Dhokla",
            Description="Discounted",
            Price=Decimal("200.00"),
            Discount=Decimal("25.00"),
        )
        Cart.objects.create(User=self.user, Menu=self.menu, Quantity=1, Cart_Total=Decimal("100.00"))
        self.authenticate(self.user)
        added = self.client.post("/food/carts/", {"Menu": discounted.pk, "Quantity": 2}, format="json")
        self.assertEqual(added.status_code, 201)
        self.assertEqual(Decimal(added.data["Cart_Total"]), Decimal("300.00"))
        response = self.client.post("/food/create_order/", {"address_id": self.address.pk}, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(Decimal(response.data["Subtotal"]), Decimal("400.00"))
        self.assertEqual(Decimal(response.data["DiscountAmount"]), Decimal("100.00"))
        self.assertEqual(Decimal(response.data["GST_amount"]), Decimal("72.00"))
        self.assertEqual(Decimal(response.data["Total"]), Decimal("502.00"))

    @override_settings(ORDER_EMAIL_NOTIFICATIONS_ENABLED=True, EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend", DEFAULT_FROM_EMAIL="orders@example.com")
    @patch("stripe.checkout.Session.retrieve")
    def test_stripe_success_confirms_payment_and_clears_cart(self, retrieve_session):
        cart = Cart.objects.create(User=self.user, Menu=self.menu, Quantity=1, Cart_Total=self.menu.Price)
        order = Order.objects.create(UserID=self.user, CartID=cart, Total=self.menu.Price)
        OrderItem.objects.create(Order=order, Menu=self.menu, Cart=cart, Quantity=1, FoodName=self.menu.foodname, UnitPrice=self.menu.Price, LineTotal=self.menu.Price)
        later_menu = Menu.objects.create(CategoryName=self.category, foodname="Later item", Description="Later", Price=Decimal("40.00"))
        later_cart = Cart.objects.create(User=self.user, Menu=later_menu, Quantity=1, Cart_Total=later_menu.Price)
        retrieve_session.return_value = SimpleNamespace(
            metadata={"order_id": str(order.pk)},
            payment_status="paid",
            amount_total=int(order.Total * 100),
            currency="inr",
        )
        response = self.client.get(f"/success/?order_id={order.pk}&session_id=cs_test_confirmed")
        self.assertEqual(response.status_code, 302)
        self.assertIn("/order?payment=success", response["Location"])
        self.assertEqual(Payment.objects.get(Order=order).PaymentStatus, Payment.COMPLETED)
        self.assertFalse(Cart.objects.get(pk=cart.pk).is_active)
        self.assertTrue(Cart.objects.get(pk=later_cart.pk).is_active)
        second_response = self.client.get(f"/success/?order_id={order.pk}&session_id=cs_test_confirmed")
        self.assertEqual(second_response.status_code, 302)
        self.assertEqual(OrderNotification.objects.filter(order=order, event_type="payment-completed").count(), 1)

    @override_settings(ORDER_EMAIL_NOTIFICATIONS_ENABLED=True, EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend", DEFAULT_FROM_EMAIL="orders@example.com")
    @patch("stripe.checkout.Session.retrieve")
    def test_unpaid_stripe_return_is_verified_and_retryable(self, retrieve_session):
        cart = Cart.objects.create(User=self.user, Menu=self.menu, Quantity=1, Cart_Total=self.menu.Price)
        order = Order.objects.create(UserID=self.user, CartID=cart, Total=Decimal("148.00"))
        Payment.objects.create(Order=order, Total_amount=order.Total, PaymentMethod="Stripe", PaymentStatus=Payment.PENDING, TransactionID="cs_cancel")
        retrieve_session.return_value = SimpleNamespace(metadata={"order_id": str(order.pk)}, payment_status="unpaid")
        first = self.client.get(f"/cancel/?order_id={order.pk}&session_id=cs_cancel")
        second = self.client.get(f"/cancel/?order_id={order.pk}&session_id=cs_cancel")
        self.assertEqual(first.status_code, 302)
        self.assertEqual(second.status_code, 302)
        self.assertEqual(Payment.objects.get(Order=order).PaymentStatus, Payment.FAILED)
        self.assertTrue(Cart.objects.get(pk=cart.pk).is_active)
        self.assertEqual(OrderNotification.objects.filter(order=order, event_type="payment-failed-cs_cancel").count(), 1)
