"""Customer boundary cases, using Django's disposable test database only."""
from datetime import timedelta
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import patch

from django.test import override_settings
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from account.models import Address, User
from food.models import Cart, Category, Menu, Order, Payment, PaymentHistory


@override_settings(ORDER_EMAIL_NOTIFICATIONS_ENABLED=False)
class CustomerBoundaryTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(email='boundary@example.test', name='Boundary', password='Secure-Test123!', phone_number='9000000781', role='user')
        self.other = User.objects.create_user(email='other-boundary@example.test', name='Other', password='Secure-Test123!', phone_number='9000000782', role='user')
        self.category = Category.objects.create(Name='Boundary')
        self.menu = Menu.objects.create(CategoryName=self.category, foodname='Test meal', Description='QA', Price=Decimal('100.00'))
        self.address = Address.objects.create(user=self.user, address='1 QA Street', country='India', state='Gujarat', city='Ahmedabad', pincode='380001')
        self.client.force_authenticate(self.user)

    def checkout(self, key='boundary-checkout'):
        self.client.post('/food/carts/', {'Menu': self.menu.pk, 'Quantity': 1}, format='json')
        result = self.client.post('/food/create_order/', {'address_id': self.address.pk}, format='json', HTTP_IDEMPOTENCY_KEY=key)
        self.assertEqual(result.status_code, 201, result.data)
        return Order.objects.get(pk=result.data['OrderID'])

    def test_duplicate_checkout_reuses_one_order(self):
        order = self.checkout()
        result = self.client.post('/food/create_order/', {'address_id': self.address.pk}, format='json', HTTP_IDEMPOTENCY_KEY='boundary-checkout')
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.data['OrderID'], order.pk)
        self.assertEqual(Order.objects.count(), 1)

    def test_checkout_key_cannot_disclose_another_customers_order(self):
        self.checkout()
        self.client.force_authenticate(self.other)
        result = self.client.post('/food/create_order/', {}, format='json', HTTP_IDEMPOTENCY_KEY='boundary-checkout')
        self.assertEqual(result.status_code, 409)
        self.assertNotIn('OrderID', result.data)

    def test_cart_rejects_invalid_quantity_forms(self):
        for value in [None, True, False, 0, -1, 1.5, '1.5', '', [], {}, 'NaN']:
            with self.subTest(quantity=value):
                result = self.client.post('/food/carts/', {'Menu': self.menu.pk, 'Quantity': value}, format='json')
                self.assertEqual(result.status_code, 400)
        self.assertFalse(Cart.objects.exists())

    def test_oversized_quantity_returns_client_error(self):
        self.client.raise_request_exception = False
        result = self.client.post('/food/carts/', {'Menu': self.menu.pk, 'Quantity': 10**30}, format='json')
        self.assertTrue(400 <= result.status_code < 500, result.status_code)

    def test_non_object_cart_body_returns_client_error(self):
        self.client.raise_request_exception = False
        result = self.client.post('/food/carts/', [], format='json')
        self.assertTrue(400 <= result.status_code < 500, result.status_code)

    def test_deleted_address_cannot_be_used_for_checkout(self):
        self.client.post('/food/carts/', {'Menu': self.menu.pk, 'Quantity': 1}, format='json')
        address_id = self.address.pk
        self.address.delete()
        result = self.client.post('/food/create_order/', {'address_id': address_id}, format='json')
        self.assertEqual(result.status_code, 404)
        self.assertFalse(Order.objects.exists())

    def test_order_snapshot_survives_address_and_menu_edits(self):
        order = self.checkout()
        self.address.address = 'Changed address'
        self.address.save()
        self.menu.foodname = 'Changed name'
        self.menu.Price = Decimal('999.00')
        self.menu.save()
        result = self.client.get('/food/orders/').data[0]
        self.assertEqual(result['delivery_address']['address'], '1 QA Street')
        self.assertEqual(result['items'][0]['FoodName'], 'Test meal')
        self.assertEqual(Decimal(result['Total']), order.Total)

    def test_cancelled_order_cannot_accept_payment(self):
        order = self.checkout()
        self.assertEqual(self.client.post(f'/food/orders/{order.pk}/cancel/').status_code, 200)
        result = self.client.post('/food/payments/', {'order_id': order.pk, 'payment_method': 'COD'}, format='json')
        self.assertEqual(result.status_code, 409)
        self.assertFalse(Payment.objects.filter(Order=order).exists())

    def test_completed_payment_cannot_be_downgraded_to_cod(self):
        order = self.checkout()
        Payment.objects.create(Order=order, Total_amount=order.Total, PaymentMethod='Stripe', PaymentStatus=Payment.COMPLETED, TransactionID='cs_paid')
        self.client.post('/food/payments/', {'order_id': order.pk, 'payment_method': 'COD'}, format='json')
        payment = Payment.objects.get(Order=order)
        self.assertEqual(payment.PaymentStatus, Payment.COMPLETED)
        self.assertEqual(payment.PaymentMethod, 'Stripe')

    def test_paid_order_cannot_start_another_stripe_charge(self):
        order = self.checkout()
        Payment.objects.create(Order=order, Total_amount=order.Total, PaymentMethod='Stripe', PaymentStatus=Payment.COMPLETED, TransactionID='cs_paid')
        with override_settings(STRIPE_SECRET_KEY='sk_test_mock_only'), patch('stripe.checkout.Session.create', return_value=SimpleNamespace(id='cs_second', url='https://example.test/checkout')) as create:
            self.client.post('/food/payments/', {'order_id': order.pk, 'payment_method': 'STRIPE'}, format='json')
            create.assert_not_called()
        self.assertEqual(Payment.objects.get(Order=order).PaymentStatus, Payment.COMPLETED)

    def test_items_added_to_same_cart_row_after_checkout_are_preserved(self):
        order = self.checkout()
        self.client.post('/food/carts/', {'Menu': self.menu.pk, 'Quantity': 1}, format='json')
        self.client.post('/food/payments/', {'order_id': order.pk, 'payment_method': 'COD'}, format='json')
        remaining = self.client.get('/food/carts/').data
        self.assertEqual(sum(item['Quantity'] for item in remaining), 1)

    def test_success_callback_replay_has_one_history_record(self):
        order = self.checkout()
        session = SimpleNamespace(metadata={'order_id': str(order.pk)}, payment_status='paid', amount_total=int(order.Total*100), currency='inr')
        with patch('stripe.checkout.Session.retrieve', return_value=session):
            for _ in range(3):
                self.client.get(f'/success/?order_id={order.pk}&session_id=cs_replay')
        self.assertEqual(PaymentHistory.objects.filter(order=order).count(), 1)

    def test_cod_retries_do_not_consume_remaining_quantity_again(self):
        order = self.checkout()
        self.client.post('/food/carts/', {'Menu': self.menu.pk, 'Quantity': 2}, format='json')
        for _ in range(3):
            result = self.client.post('/food/payments/', {'order_id': order.pk, 'payment_method': 'COD'}, format='json')
            self.assertEqual(result.status_code, 201)
        self.assertEqual(self.client.get('/food/carts/').data[0]['Quantity'], 2)
        self.assertEqual(PaymentHistory.objects.filter(order=order).count(), 1)
        order.refresh_from_db()
        self.assertIsNotNone(order.cart_consumed_at)

    def test_stripe_callback_retries_preserve_remaining_same_item(self):
        order = self.checkout()
        self.client.post('/food/carts/', {'Menu': self.menu.pk, 'Quantity': 2}, format='json')
        session = SimpleNamespace(metadata={'order_id': str(order.pk)}, payment_status='paid', amount_total=int(order.Total*100), currency='inr')
        with patch('stripe.checkout.Session.retrieve', return_value=session):
            for _ in range(3):
                self.client.get(f'/success/?order_id={order.pk}&session_id=cs_repeat')
        self.assertEqual(self.client.get('/food/carts/').data[0]['Quantity'], 2)

    def test_quantity_limit_checks_total_and_update_without_mutation(self):
        result = self.client.post('/food/carts/', {'Menu': self.menu.pk, 'Quantity': 99}, format='json')
        self.assertEqual(result.status_code, 201)
        cart_id = result.data['CartID']
        result = self.client.post('/food/carts/', {'Menu': self.menu.pk, 'Quantity': 1}, format='json')
        self.assertEqual(result.status_code, 400)
        for body in [[], {'Quantity': 100}, {'Quantity': 10**30}]:
            self.assertEqual(self.client.put(f'/food/carts/{cart_id}/', body, format='json').status_code, 400)
        self.assertEqual(Cart.objects.get(pk=cart_id).Quantity, 99)

    def test_long_menu_id_and_malformed_payment_are_client_errors(self):
        result = self.client.post('/food/carts/', {'Menu': '9'*5000, 'Quantity': 1}, format='json')
        self.assertEqual(result.status_code, 400)
        self.assertEqual(self.client.post('/food/payments/', [], format='json').status_code, 400)

    def test_excessive_line_amount_does_not_create_cart(self):
        self.menu.Price = Decimal('99999999.99')
        self.menu.save()
        result = self.client.post('/food/carts/', {'Menu': self.menu.pk, 'Quantity': 2}, format='json')
        self.assertEqual(result.status_code, 400)
        self.assertFalse(Cart.objects.exists())

    def test_cancelled_order_never_starts_stripe_checkout(self):
        order = self.checkout()
        self.client.post(f'/food/orders/{order.pk}/cancel/')
        with override_settings(STRIPE_SECRET_KEY='sk_test_mock_only'), patch('stripe.checkout.Session.create') as create:
            result = self.client.post('/food/payments/', {'order_id': order.pk, 'payment_method': 'STRIPE'}, format='json')
        self.assertEqual(result.status_code, 409)
        create.assert_not_called()

    def test_migration_marks_historically_consumed_orders_only(self):
        from importlib import import_module
        from django.apps import apps
        from django.db import connection
        order = self.checkout()
        unpaid = Order.objects.create(UserID=self.user, Total=Decimal('148.00'))
        Payment.objects.create(Order=order, Total_amount=order.Total, PaymentMethod='COD')
        migration = import_module('food.migrations.0049_order_cart_consumed_at')
        migration.mark_existing_consumption(apps, SimpleNamespace(connection=connection))
        order.refresh_from_db()
        unpaid.refresh_from_db()
        self.assertIsNotNone(order.cart_consumed_at)
        self.assertIsNone(unpaid.cart_consumed_at)

    def test_late_cancel_callback_does_not_downgrade_paid_state(self):
        order = self.checkout()
        Payment.objects.create(Order=order, Total_amount=order.Total, PaymentMethod='Stripe', PaymentStatus=Payment.COMPLETED, TransactionID='cs_paid')
        session = SimpleNamespace(metadata={'order_id': str(order.pk)}, payment_status='unpaid')
        with patch('stripe.checkout.Session.retrieve', return_value=session):
            self.client.get(f'/cancel/?order_id={order.pk}&session_id=cs_paid')
        self.assertEqual(Payment.objects.get(Order=order).PaymentStatus, Payment.COMPLETED)

    def test_stripe_provider_outage_is_recoverable(self):
        order = self.checkout()
        with override_settings(STRIPE_SECRET_KEY='sk_test_mock_only'), patch('stripe.checkout.Session.create', side_effect=RuntimeError('provider unavailable')):
            result = self.client.post('/food/payments/', {'order_id': order.pk, 'payment_method': 'STRIPE'}, format='json')
        self.assertEqual(result.status_code, 502)
        self.assertTrue(Cart.objects.filter(User=self.user, is_active=True).exists())
        self.assertFalse(Payment.objects.filter(Order=order, PaymentStatus=Payment.COMPLETED).exists())

    def test_expired_and_invalid_tokens_cannot_read_private_data(self):
        token = RefreshToken.for_user(self.user).access_token
        token.set_exp(lifetime=timedelta(seconds=-10))
        self.client.force_authenticate(user=None)
        for value in [str(token), 'invalid-token']:
            self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {value}')
            for route in ['/food/orders/', '/food/carts/', '/food/favorites/', '/api/user/Profile/']:
                with self.subTest(route=route):
                    self.assertEqual(self.client.get(route).status_code, 401)

    def test_regular_customer_cannot_read_admin_lists(self):
        for route in ['/food/orderlist/', '/food/support/requests/', '/api/user/get-all-user/', '/api/user/addresslist/']:
            with self.subTest(route=route):
                self.assertIn(self.client.get(route).status_code, [401, 403])

    def test_support_rejects_empty_and_oversized_messages(self):
        order = self.checkout()
        for message in ['', '   ', 'x'*2001]:
            with self.subTest(length=len(message)):
                result = self.client.post('/food/support/requests/', {'order_id': order.pk, 'message': message}, format='json')
                self.assertEqual(result.status_code, 400)

    def test_favorite_repeated_add_and_delete_are_safe(self):
        for _ in range(3):
            self.client.post('/food/favorites/', {'menu_id': self.menu.pk}, format='json')
        self.assertEqual(len(self.client.get('/food/favorites/').data), 1)
        self.assertEqual(self.client.delete(f'/food/favorites/{self.menu.pk}/').status_code, 204)
        self.assertEqual(self.client.delete(f'/food/favorites/{self.menu.pk}/').status_code, 404)
