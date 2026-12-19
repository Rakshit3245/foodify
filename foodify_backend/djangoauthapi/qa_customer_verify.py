"""Repeatable customer API audit, restricted to the disposable QA database.

Runs through Django's HTTP request stack with real JWTs. Stripe calls are mocked.
Reports failures rather than hiding them behind a passing happy-path test.
"""
import json
import logging
import os
from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from uuid import uuid4

os.environ['DJANGO_SETTINGS_MODULE'] = 'qa_customer_settings'
import django
django.setup()
from django.conf import settings
from django.test import override_settings
from rest_framework.test import APIClient
from account.models import User
from food.models import Cart, Menu, Order, Payment, PaymentHistory

assert Path(settings.DATABASES['default']['NAME']).parent.name == '.qa'
logging.disable(logging.CRITICAL)
results = []

def check(name, passed, observed, endpoint=''):
    results.append({'check': name, 'result': 'PASS' if passed else 'FAIL', 'observed': observed, 'endpoint': endpoint})
    print(f'{results[-1]["result"]}: {name}: {observed}')

def call(client, method, path, data=None):
    response = getattr(client, method)(path, data=data or {}, format='json')
    try:
        payload = response.json()
    except (ValueError, AttributeError, TypeError):
        payload = None
    return response, payload


preflight_client = APIClient()
preflight = preflight_client.options(
    '/food/create_order/',
    HTTP_ORIGIN='http://127.0.0.1:3001',
    HTTP_ACCESS_CONTROL_REQUEST_METHOD='POST',
    HTTP_ACCESS_CONTROL_REQUEST_HEADERS='authorization,content-type,idempotency-key',
)
allowed_headers = preflight.get('Access-Control-Allow-Headers', '').lower()
check(
    'Checkout browser preflight allows idempotency header',
    preflight.status_code in (200, 204) and 'idempotency-key' in allowed_headers,
    f'{preflight.status_code}, {allowed_headers}',
    '/food/create_order/',
)

def account(suffix):
    client = APIClient()
    client.raise_request_exception = False
    tag = uuid4().hex[:10]
    email = f'qa-{suffix}-{tag}@example.com'
    phone = f'9{int(tag, 16) % 1000000000:09d}'
    password = 'CustomerQa123!'
    response, data = call(client, 'post', '/api/user/register/', {
        'name': f'QA {suffix}', 'email': email, 'phone_number': phone,
        'password': password, 'password2': password, 'role': 'user',
    })
    check(f'{suffix}: registration', response.status_code == 201, response.status_code, '/api/user/register/')
    response, data = call(client, 'post', '/api/user/login/', {'email': email, 'password': 'WrongPassword'})
    check(f'{suffix}: incorrect password rejected', response.status_code == 401, response.status_code, '/api/user/login/')
    response, data = call(client, 'post', '/api/user/login/', {'email': email, 'password': password})
    check(f'{suffix}: JWT login', response.status_code == 200 and 'access_token' in (data or {}), response.status_code, '/api/user/login/')
    client.credentials(HTTP_AUTHORIZATION=f'Bearer {data["access_token"]}')
    return client, User.objects.get(email=email), data

with override_settings(DEBUG=False):
    guest = APIClient()
    guest.raise_request_exception = False
    for path in ['/food/menu/', '/food/food/search/dhokla/']:
        response, data = call(guest, 'get', path)
        check('Public catalog read', response.status_code == 200, response.status_code, path)
    for path in ['/food/carts/', '/food/orders/', '/api/user/Profile/', '/api/user/addresses/']:
        response, data = call(guest, 'get', path)
        check('Guest denied private endpoint', response.status_code == 401, response.status_code, path)
    response, data = call(guest, 'post', '/api/user/register/', {'email': 'invalid', 'password': 'one', 'password2': 'two'})
    check('Invalid registration rejected', response.status_code == 400, response.status_code, '/api/user/register/')

    client, user, tokens = account('customer')
    other, other_user, _ = account('other')
    response, data = call(client, 'get', '/food/categories/')
    check('Authenticated category list', response.status_code == 200, response.status_code, '/food/categories/')
    categories = data
    for category in categories:
        response, data = call(client, 'get', f'/food/food-by-category-id/{category["ID"]}/')
        check(f'Category filter: {category["Name"]}', response.status_code == 200 and all(item['CategoryName'] == category['Name'] for item in data), f'{response.status_code}, {len(data)} items')
    for path in ['/api/user/index/', '/api/user/get-all-user/', '/api/user/addresslist/', '/food/orderlist/']:
        response, data = call(client, 'get', path)
        check('Customer denied admin endpoint', response.status_code == 403, response.status_code, path)
    expired = APIClient()
    expired.credentials(HTTP_AUTHORIZATION='Bearer invalid-or-expired-token')
    response, data = call(expired, 'get', '/food/carts/')
    check('Invalid JWT rejected', response.status_code == 401, response.status_code)
    response, data = call(client, 'get', '/api/user/Profile/')
    check('Profile contains signed-in customer', response.status_code == 200 and data['user']['id'] == user.pk, response.status_code, '/api/user/Profile/')
    check('Profile excludes password', 'password' not in data['user'], 'password omitted' if 'password' not in data['user'] else 'password exposed')
    address = {'address': '1 QA Street', 'country': 'India', 'state': 'Gujarat', 'city': 'Ahmedabad', 'pincode': '380001'}
    response, data = call(client, 'post', '/api/user/addresses/create/', address)
    check('Create address', response.status_code == 201, response.status_code, '/api/user/addresses/create/')
    address_id = data['id']
    response, data = call(client, 'put', f'/api/user/addresses/update/{address_id}/', {**address, 'address': '2 QA Street'})
    check('Update address', response.status_code == 200 and data['address'] == '2 QA Street', response.status_code)
    response, data = call(client, 'get', '/api/user/addresses/')
    check('Saved address listed', response.status_code == 200 and len(data) == 1, f'{len(data)} address')
    response, data = call(other, 'get', f'/api/user/addresses/{address_id}/')
    check('Other customer cannot read address', response.status_code == 404, response.status_code)
    response, data = call(client, 'put', '/api/user/Profile/', {**address, 'address': '3 QA Street'})
    check('Profile address update endpoint', response.status_code == 200, response.status_code)

    menu_a = Menu.objects.get(foodname='QA Dhokla')
    menu_b = Menu.objects.get(foodname='QA Thali')
    response, data = call(guest, 'get', f'/food/menu/{menu_a.pk}/')
    check('Public menu detail exposes discounted price', response.status_code == 200 and Decimal(str(data['SalePrice'])) == Decimal('90'), response.status_code)
    response, data = call(client, 'get', '/food/carts/')
    check('New customer cart empty', response.status_code == 200 and data == [], response.status_code)
    response, data = call(client, 'post', '/food/create_order/', {'address_id': address_id})
    check('Empty checkout rejected', response.status_code == 404, response.status_code)
    response, data = call(client, 'post', '/food/carts/', {'Menu': menu_a.pk, 'Quantity': 1})
    cart_a = data['CartID']
    check('Add discounted item', response.status_code == 201 and Decimal(data['Cart_Total']) == Decimal('90'), f'{response.status_code}, line total {data.get("Cart_Total")}')
    response, data = call(client, 'post', '/food/carts/', {'Menu': menu_a.pk, 'Quantity': 1})
    check('Repeat add merges item quantity', response.status_code == 200 and data['Quantity'] == 2, f'quantity {data.get("Quantity")}')
    response, data = call(client, 'put', f'/food/carts/{cart_a}/', {'Quantity': 3})
    check('Increase quantity', response.status_code == 200 and Decimal(data['Cart_Total']) == Decimal('270'), f'{response.status_code}, total {data.get("Cart_Total")}')
    response, data = call(client, 'put', f'/food/carts/{cart_a}/', {'Quantity': 2})
    check('Decrease quantity', response.status_code == 200 and data['Quantity'] == 2, f'quantity {data.get("Quantity")}')
    response, data = call(client, 'put', f'/food/carts/{cart_a}/', {'Quantity': 0})
    check('Zero quantity rejected', response.status_code == 400, response.status_code)
    response, data = call(client, 'post', '/food/carts/', {'Menu': menu_a.pk, 'Quantity': 1.5})
    check('Fractional quantity rejected', response.status_code == 400, response.status_code)
    call(client, 'put', f'/food/carts/{cart_a}/', {'Quantity': 2})
    response, data = call(client, 'post', '/food/carts/', {'Menu': 99999999, 'Quantity': 1})
    check('Missing menu returns client error', response.status_code == 404, response.status_code)
    response, data = call(client, 'post', '/food/carts/', {'Menu': menu_b.pk, 'Quantity': 1})
    cart_b = data['CartID']
    check('Add second cart item', response.status_code == 201 and Decimal(data['Cart_Total']) == Decimal('150'), f'{response.status_code}, total {data.get("Cart_Total")}')
    response, data = call(other, 'put', f'/food/carts/{cart_a}/', {'Quantity': 50})
    check('Other customer cannot modify cart', response.status_code == 404, response.status_code)
    response, data = call(client, 'get', '/food/cart/items/')
    check('Legacy cart items endpoint', response.status_code == 200, response.status_code, '/food/cart/items/')
    response, data = call(client, 'post', '/food/create_order/', {'address_id': address_id})
    order_id = data['OrderID']
    check('Two-item checkout includes discount, shipping, GST', response.status_code == 201 and Decimal(data['Subtotal']) == Decimal('330') and Decimal(data['Total']) == Decimal('419.40'), f'subtotal={data.get("Subtotal")}, total={data.get("Total")}')
    check('Order exposes both purchased items', len(data.get('items', data.get('OrderItems', []))) == 2, f'{len(data.get("items", data.get("OrderItems", [])))} order lines')
    check('Order records delivery address', bool(data.get('delivery_address', {}).get('address')), data.get('delivery_address', {}))
    response, data = call(client, 'get', '/food/orders/')
    check('Customer order history', response.status_code == 200 and any(o['OrderID'] == order_id for o in data), f'{len(data)} order')
    response, data = call(other, 'get', '/food/orders/')
    check('Other customer order history private', response.status_code == 200 and data == [], response.status_code)
    response, data = call(other, 'get', f'/food/orders/update/{order_id}/')
    check('Other customer cannot read order details', response.status_code == 403, response.status_code)
    response, data = call(client, 'get', f'/food/orders/update/{order_id}/')
    check('Customer can read own order detail', response.status_code == 200, response.status_code)
    response, data = call(client, 'put', f'/food/orders/{order_id}/change-status/', {'status': 'Delivered'})
    check('Customer cannot mark own order delivered', response.status_code == 403, response.status_code)
    response, data = call(client, 'post', '/food/payments/', {'order_id': order_id, 'payment_method': 'unknown'})
    check('Unsupported payment rejected', response.status_code == 400, response.status_code)
    response, data = call(other, 'post', '/food/payments/', {'order_id': order_id, 'payment_method': 'COD'})
    check('Other customer cannot pay order', response.status_code == 404, response.status_code)
    response, data = call(client, 'post', '/food/payments/', {'order_id': order_id, 'payment_method': 'COD'})
    check('COD checkout succeeds', response.status_code == 201 and Payment.objects.get(Order_id=order_id).PaymentMethod == 'COD', response.status_code)
    response, data = call(client, 'get', '/food/carts/')
    check('COD clears active cart', response.status_code == 200 and data == [], f'{len(data)} active cart rows')
    response, data = call(client, 'get', '/food/orders/')
    check('Order remains in history after cart clears', any(o['OrderID'] == order_id and Decimal(o['Total']) == Decimal('419.40') for o in data), response.status_code)
    call(client, 'post', '/food/payments/', {'order_id': order_id, 'payment_method': 'COD'})
    check('Retrying payment does not duplicate history', PaymentHistory.objects.filter(order_id=order_id).count() == 1, f'{PaymentHistory.objects.filter(order_id=order_id).count()} payment history rows')

    response, data = call(client, 'post', '/food/carts/', {'Menu': menu_a.pk, 'Quantity': 1})
    removable = data['CartID']
    response, data = call(client, 'delete', f'/food/carts/{removable}/')
    check('Remove cart item', response.status_code == 204, response.status_code)
    response, data = call(client, 'delete', f'/api/user/addresses/delete/{address_id}/')
    check('Delete saved address', response.status_code == 204, response.status_code)

    response, data = call(client, 'post', '/api/user/addresses/create/', address)
    address_id = data['id']
    call(client, 'post', '/food/carts/', {'Menu': menu_a.pk, 'Quantity': 1})
    response, data = call(client, 'post', '/food/create_order/', {'address_id': address_id})
    stripe_order = data['OrderID']
    response, data = call(client, 'post', '/food/payments/', {'order_id': stripe_order, 'payment_method': 'STRIPE'})
    check('Unconfigured Stripe gives clear error', response.status_code == 503 and 'not configured' in data.get('error', ''), response.status_code)
    with override_settings(STRIPE_SECRET_KEY='qa-mocked-only'), patch('stripe.checkout.Session.create', return_value=SimpleNamespace(id='cs_qa_mock', url='https://example.com/qa-checkout')) as create_session:
        response, data = call(client, 'post', '/food/payments/', {'order_id': stripe_order, 'payment_method': 'STRIPE'})
        amount = create_session.call_args.kwargs['line_items'][0]['price_data']['unit_amount']
        check('Stripe session uses server total in paise (mocked)', response.status_code == 201 and amount == 13620, f'{response.status_code}, {amount} paise')
    active_before = Cart.objects.filter(User=user, is_active=True).count()
    response, _ = call(guest, 'get', f'/cancel/?order_id={stripe_order}')
    check('Stripe cancel returns to payment and preserves cart', response.status_code == 302 and '/payment?payment=cancelled' in response['Location'] and Cart.objects.filter(User=user, is_active=True).count() == active_before, response.status_code)
    expected_stripe_amount = int(Order.objects.get(pk=stripe_order).Total * 100)
    for label, metadata, payment_status in [('unpaid', str(stripe_order), 'unpaid'), ('wrong order', '999999', 'paid')]:
        with patch('stripe.checkout.Session.retrieve', return_value=SimpleNamespace(metadata={'order_id': metadata}, payment_status=payment_status, amount_total=expected_stripe_amount, currency='inr')):
            response, _ = call(guest, 'get', f'/success/?order_id={stripe_order}&session_id=cs_qa_mock')
            check(f'Stripe {label} callback rejected (mocked)', 'payment=failed' in response['Location'] and Payment.objects.get(Order_id=stripe_order).PaymentStatus == Payment.PENDING, response.status_code)
    call(client, 'post', '/food/carts/', {'Menu': menu_b.pk, 'Quantity': 1})
    late_cart = Cart.objects.get(User=user, Menu=menu_b, is_active=True)
    with patch('stripe.checkout.Session.retrieve', return_value=SimpleNamespace(metadata={'order_id': str(stripe_order)}, payment_status='paid', amount_total=expected_stripe_amount, currency='inr')):
        response, _ = call(guest, 'get', f'/success/?order_id={stripe_order}&session_id=cs_qa_mock')
    check('Paid Stripe callback completes payment (mocked)', response.status_code == 302 and Payment.objects.get(Order_id=stripe_order).PaymentStatus == Payment.COMPLETED, response.status_code)
    late_cart.refresh_from_db()
    check('Payment preserves items added after checkout', late_cart.is_active, f'late cart is_active={late_cart.is_active}')

    # Observe ownership validation on the alternate order-create endpoint.
    victim_cart = Cart.objects.create(User=other_user, Menu=menu_a, Quantity=1, Cart_Total=Decimal('90'))
    response, data = call(client, 'post', '/food/orders/create/', {'CartID': victim_cart.pk, 'Total': '0'})
    check('Alternate order creation route is disabled', response.status_code == 405, response.status_code, '/food/orders/create/')
    response, data = call(client, 'put', f'/food/orders/update/{order_id}/', {
        'UserID': user.pk, 'CartID': cart_b, 'Total': '419.40', 'OrderStatus': 'Delivered',
    })
    check('Alternate update cannot bypass admin-only delivery status', response.status_code in (400, 403, 405), response.status_code, f'/food/orders/update/{order_id}/')
    response, data = call(client, 'put', f'/food/orders/update/{order_id}/', {
        'UserID': other_user.pk, 'CartID': cart_b, 'Total': '419.40',
    })
    check('Customer cannot transfer own order to another account', response.status_code in (400, 403, 405), response.status_code, f'/food/orders/update/{order_id}/')
    response, data = call(client, 'post', '/api/user/changepasssword/', {'password': 'ChangedQa123!', 'password2': 'Mismatch'})
    check('Password mismatch rejected', response.status_code == 400, response.status_code)
    response, data = call(client, 'post', '/api/user/changepasssword/', {'password': 'ChangedQa123!', 'password2': 'ChangedQa123!'})
    check('Disposable customer password-change API', response.status_code == 200, response.status_code)
    auth_check = APIClient()
    response, data = call(auth_check, 'post', '/api/user/login/', {'email': user.email, 'password': 'ChangedQa123!'})
    check('Login with updated disposable password', response.status_code == 200, response.status_code)
    response, data = call(client, 'post', '/api/user/logout/', {'refresh_token': tokens['refresh_token']})
    check('Server logout accepts refresh token', response.status_code == 205, response.status_code, '/api/user/logout/')

report = {'environment': 'isolated .qa/customer.sqlite3, Django APIClient with real JWT authentication; no external payments', 'checks': results, 'passed': sum(r['result'] == 'PASS' for r in results), 'failed': sum(r['result'] == 'FAIL' for r in results)}
output = settings.BASE_DIR / '.qa' / 'customer-api-results.json'
output.write_text(json.dumps(report, indent=2), encoding='utf-8')
print(f'\nResults: {report["passed"]} passed, {report["failed"]} failed. Report: {output}')
raise SystemExit(1 if report['failed'] else 0)
