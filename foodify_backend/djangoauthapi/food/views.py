from django.http import Http404, JsonResponse
from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Prefetch
from django.utils import timezone
from django.core.mail import send_mail
from django.shortcuts import get_object_or_404, redirect
from rest_framework.response import Response
from rest_framework.decorators import api_view, permission_classes
from .models import Cart, Favorite, Menu, Order, Category, OrderItem, OrderNotification, OrderSupportRequest, Payment, PaymentHistory
from .serializers import CartSerializer, MenuSerializer, OrderItemSerializer, OrderSerializer, CategorySerializer
from rest_framework.permissions import AllowAny, IsAdminUser, IsAuthenticated
from rest_framework import status
from rest_framework.permissions import IsAuthenticated, BasePermission
from rest_framework.decorators import api_view, permission_classes
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from .models import Cart
from .serializers import CartSerializer
import jwt
import re
from collections.abc import Mapping
from account.models import Address


def send_order_notification(order, event_type, subject, message):
    """Persist each notification event before sending so failed mail can be retried safely."""
    if not getattr(settings, 'ORDER_EMAIL_NOTIFICATIONS_ENABLED', False):
        return None
    notification, _ = OrderNotification.objects.get_or_create(
        order=order,
        event_type=event_type,
        defaults={
            'recipient': order.UserID.email,
            'subject': subject,
            'message': message,
        },
    )
    if notification.state == OrderNotification.SENT:
        return notification
    notification.attempts += 1
    try:
        send_mail(notification.subject, notification.message, settings.DEFAULT_FROM_EMAIL, [notification.recipient], fail_silently=False)
        notification.state = OrderNotification.SENT
        notification.last_error = ''
        notification.sent_at = timezone.now()
    except Exception as error:
        notification.state = OrderNotification.FAILED
        notification.last_error = str(error)[:2000]
    notification.save(update_fields=['attempts', 'state', 'last_error', 'sent_at'])
    return notification


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def retry_order_notification(request, notification_id):
    if not request.user.is_admin:
        return Response({'error': 'Administrator access required'}, status=status.HTTP_403_FORBIDDEN)
    if not getattr(settings, 'ORDER_EMAIL_NOTIFICATIONS_ENABLED', False):
        return Response({'error': 'Order email notifications are disabled'}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
    notification = get_object_or_404(OrderNotification, pk=notification_id)
    notification = send_order_notification(notification.order, notification.event_type, notification.subject, notification.message)
    if notification.state != OrderNotification.SENT:
        return Response({'error': 'Email delivery failed; this notification can be retried', 'notification_id': notification.pk}, status=status.HTTP_502_BAD_GATEWAY)
    return Response({'message': 'Notification sent', 'notification_id': notification.pk}, status=status.HTTP_200_OK)
@permission_classes([IsAuthenticated])
# Custom permission class for admin users
class IsAdminUserOrReadOnly(BasePermission):
    def has_permission(self, request, view):
        if request.method in ['GET', 'HEAD', 'OPTIONS']:
            return True
        return request.user and request.user.is_staff

# Food views
@api_view(['GET', 'POST'])
def food_list_create_view(request):
    if request.method == 'GET':
        foods = Menu.objects.all()
        serializer = MenuSerializer(foods, many=True)
        return Response(serializer.data)
    elif request.method == 'POST':
        if request.user.is_authenticated and request.user.is_admin:
            serializer = MenuSerializer(data=request.data)
            if serializer.is_valid():
                serializer.save()
                return Response(serializer.data, status=201)
            return Response(serializer.errors, status=400)
        else:
            return Response({'message': 'Only admin users can create food items'}, status=403)
    elif request.method == 'PUT':
        serializer = MenuSerializer(foods, data=request.data)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)  
    elif request.method == 'DELETE':
        if request.user.is_admin:
            foods.delete()
            return Response({'message': 'delete food items sucessfully'},status=status.HTTP_204_NO_CONTENT)
        else:
            return Response({'message': 'Only admin users can delete food items'}, status=status.HTTP_403_FORBIDDEN)

# this api is if catogry id pass list all food are show base on catogry id 
@api_view(['GET'])
def food_list_by_category_id_view(request, pk=None):
    category_id = pk or request.query_params.get('category_id')
    if not category_id:
        return Response({'message': 'Category ID is required'}, status=status.HTTP_400_BAD_REQUEST)
    foods = Menu.objects.filter(CategoryName_id=category_id)
    serializer = MenuSerializer(foods, many=True)
    return Response(serializer.data)
    

@api_view(['GET', 'PUT', 'DELETE'])
def food_retrieve_update_destroy_view(request, pk):
    try:
        food = Menu.objects.get(pk=pk)
    except Menu.DoesNotExist:
        return Response(status=404)

    if request.method == 'GET':
        serializer = MenuSerializer(food)
        return Response(serializer.data)
    elif request.method == 'PUT':
        if not request.user.is_authenticated or not request.user.is_admin:
            return Response({'message': 'Only admin users can update food items'}, status=status.HTTP_403_FORBIDDEN)
        serializer = MenuSerializer(food, data=request.data)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)
        return Response(serializer.errors, status=400)
    elif request.method == 'DELETE':
        if not request.user.is_authenticated or not request.user.is_admin:
            return Response({'message': 'Only admin users can delete food items'}, status=status.HTTP_403_FORBIDDEN)
        food.delete()
        return Response(status=204)
# food name  search 

@api_view(['GET'])
def food_list_search_view(request, foodname):
    if request.method == 'GET':
        foods = Menu.objects.filter(foodname__icontains=foodname)
        serializer = MenuSerializer(foods, many=True)
        formatted_response = {'foods': serializer.data}
        return Response(formatted_response)

# Category views
@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated, IsAdminUserOrReadOnly])
def category_list_create_view(request):
    if request.method == 'GET':
        categories = Category.objects.all()
        serializer = CategorySerializer(categories, many=True)
        return Response(serializer.data)
    elif request.method == 'POST':
        serializer = CategorySerializer(data=request.data)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data, status=201)
        return Response(serializer.errors, status=400)

@api_view(['GET', 'PUT', 'DELETE'])
@permission_classes([IsAuthenticated, IsAdminUserOrReadOnly])
def category_retrieve_update_destroy_view(request, pk):
    try:    
        category = Category.objects.get(pk=pk)
    except Category.DoesNotExist:
        return Response(status=404)

    if request.method == 'GET':
        serializer = CategorySerializer(category)
        return Response(serializer.data)
    elif request.method == 'PUT':
        serializer = CategorySerializer(category, data=request.data)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)
        return Response(serializer.errors, status=400)
    elif request.method == 'DELETE':
        category.delete()
        return Response(status=204)



# ______-___________________________________________________________--________________________________________-----------------
from rest_framework.authtoken.models import Token
# food ordere  api
@api_view(['GET', 'POST', 'PUT', 'DELETE'])
@permission_classes([IsAuthenticated])
def food_create_view(request):
    if request.method == 'GET':
        # Handle GET request to retrieve all food items
        foods = Menu.objects.all()
        serializer = MenuSerializer(foods, many=True)
        return Response(serializer.data)

    elif request.method == 'POST':
          # Handle POST request to create a new food item
        if request.user.is_admin:
            serializer = MenuSerializer(data=request.data)
            if serializer.is_valid():
                serializer.save()
                return Response(serializer.data, status=status.HTTP_201_CREATED)
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        else:
            return Response({'message': 'Only admin users can create food items'}, status=status.HTTP_403_FORBIDDEN)

    elif request.method == 'PUT':
        try:
            food = Menu.objects.get(pk=request.data.get('MenuID'))
        except Menu.DoesNotExist:
            return Response({'message': 'Food item not found'}, status=status.HTTP_404_NOT_FOUND)
        
        if request.user.is_admin:
            serializer = MenuSerializer(food, data=request.data)
            if serializer.is_valid():
                serializer.save()
                return Response(serializer.data)
            else:
                return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        else:
            return Response({'message': 'Only admin users can update food items'}, status=status.HTTP_403_FORBIDDEN)

    elif request.method == 'DELETE':
        try:
            food = Menu.objects.get(pk=request.data.get('id'))
        except Menu.DoesNotExist:
            return Response({'message': 'Food item not found'}, status=status.HTTP_404_NOT_FOUND)

        if request.user.is_admin:
            food.delete()
            return Response(status=status.HTTP_204_NO_CONTENT)
        else:
            return Response({'message': 'Only admin users can delete food items'}, status=status.HTTP_403_FORBIDDEN)
        

# cart api



def decode_token(token):
    try:
        payload = jwt.decode(token, 'django-insecure-+(63*0!ov&$xz4ydg4c)+&)h%naxj0o-s0ur!a388d9g5uun(5', algorithms=['HS256'])
        return payload['user_id']
    except jwt.DecodeError:
        return None

#  cart api

from rest_framework.permissions import IsAuthenticated, BasePermission

class IsOwnerOrAdmin(BasePermission):
    def has_object_permission(self, request, view, obj):
        # Allow admin users to perform any action
        if request.user.is_admin:
            return True
        # Allow owners to perform PUT and DELETE actions
        return obj.User_id == request.user.id


def parse_positive_integer(value):
    """Accept integer JSON values and digit-only form strings, never truncate floats."""
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value if 0 < value <= 9223372036854775807 else None
    if isinstance(value, str) and re.fullmatch(r'[1-9][0-9]*', value.strip()):
        digits = value.strip()
        return parse_positive_integer(int(digits)) if len(digits) <= 19 else None
    return None
    

@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def cart_list(request):
    if request.method == 'GET':
        # Recalculate existing rows too, so carts created before discount support
        # use the same discounted price as checkout.
        carts = update_cart_total(request.user)
        serializer = CartSerializer(carts, many=True)
        return Response(serializer.data)
    
    return add_cart_item(request)


@transaction.atomic
def add_cart_item(request):
    data = request.data
    if not isinstance(data, Mapping):
        return Response({'error': 'Expected a JSON object'}, status=400)
    menu_id = parse_positive_integer(data.get('Menu'))
    quantity = parse_positive_integer(data.get('Quantity', 1))
    if menu_id is None:
        return Response({'error': 'A valid menu item is required'}, status=status.HTTP_400_BAD_REQUEST)
    if quantity is None or quantity > 99:
        return Response({'error': 'Quantity must be an integer between 1 and 99'}, status=400)
    menu = Menu.objects.filter(pk=menu_id).first()
    if menu is None:
        return Response({'error': 'Menu item does not exist'}, status=status.HTTP_404_NOT_FOUND)
    if not menu.IsAvailable:
        return Response({'error': 'This menu item is sold out'}, status=status.HTTP_409_CONFLICT)

    existing = Cart.objects.select_for_update().filter(User=request.user, Menu=menu, is_active=True).first()
    combined = quantity + (existing.Quantity if existing else 0)
    if combined > 99 or discounted_menu_price(menu) * combined > Decimal('99999999.99'):
        return Response({'error': 'Cart quantity or amount exceeds the supported limit'}, status=400)
    cart_item, created = Cart.objects.get_or_create(
        User=request.user,
        Menu=menu,
        is_active=True,
        defaults={'Quantity': quantity, 'Cart_Total': discounted_menu_price(menu) * quantity},
    )
    if not created:
        cart_item.Quantity += quantity
        cart_item.Cart_Total = discounted_menu_price(menu) * cart_item.Quantity
        cart_item.save(update_fields=['Quantity', 'Cart_Total'])
    update_cart_total(request.user)
    return Response(CartSerializer(cart_item).data, status=status.HTTP_200_OK if not created else status.HTTP_201_CREATED)

@api_view(['PUT', 'DELETE'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def cart_detail(request, pk):
    cart = get_object_or_404(Cart.objects.select_for_update(), pk=pk, User=request.user, is_active=True)

    if request.method == 'DELETE':
        cart.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    if not isinstance(request.data, Mapping):
        return Response({'error': 'Expected a JSON object'}, status=400)
    quantity = parse_positive_integer(request.data.get('Quantity'))
    if quantity is None or quantity > 99:
        return Response({'error': 'Quantity must be an integer between 1 and 99'}, status=400)
    if discounted_menu_price(cart.Menu) * quantity > Decimal('99999999.99'):
        return Response({'error': 'Cart amount exceeds the supported limit'}, status=400)

    cart.Quantity = quantity
    if not cart.Menu.IsAvailable:
        return Response({'error': 'This menu item is sold out'}, status=status.HTTP_409_CONFLICT)
    cart.Cart_Total = discounted_menu_price(cart.Menu) * quantity
    cart.save(update_fields=['Quantity', 'Cart_Total'])
    update_cart_total(request.user)
    return Response(CartSerializer(cart).data)

def update_cart_total(user):
    cart_items = list(Cart.objects.filter(User=user, is_active=True).select_related('Menu'))
    changed_items = []
    for item in cart_items:
        current_total = discounted_menu_price(item.Menu) * item.Quantity
        if item.Cart_Total != current_total:
            item.Cart_Total = current_total
            changed_items.append(item)
    if changed_items:
        Cart.objects.bulk_update(changed_items, ['Cart_Total'])
    return cart_items


# there are multiple items are added cart then sub total are show 

# @api_view(['GET', 'POST'])
# @permission_classes([IsAuthenticated])
# def cart_items_list(request):
#     if request.method == 'GET':
#         carts = Cart.objects.filter(User=request.user)
#         serializer = CartSerializer(carts, many=True)
#         return Response(serializer.data)
    
#     elif request.method == 'POST':
#         data = request.data
#         menu_ids = data.get('menu_ids', [])
#         quantities = data.get('quantities', [])
        
#         if len(menu_ids) != len(quantities):
#             return Response({"error": "The number of menu IDs must match the number of quantities"}, status=status.HTTP_400_BAD_REQUEST)

#         subtotal = 0
#         for i in range(len(menu_ids)):
#             menu_id = menu_ids[i]
#             quantity = int(quantities[i])

#             try:
#                 cart_item = Cart.objects.get(User=request.user, Menu_id=menu_id)
#                 cart_item.Quantity += quantity
#                 cart_item.save()
#                 update_cart_total(request.user)
#                 subtotal += cart_item.Cart_Total
#             except Cart.DoesNotExist:
#                 try:
#                     menu = Menu.objects.get(pk=menu_id)
#                     cart_total = menu.Price * quantity  # Calculate the initial cart total
#                     cart = Cart.objects.create(User=request.user, Menu=menu, Quantity=quantity, Cart_Total=cart_total)
#                     subtotal += cart_total
#                 except Menu.DoesNotExist:
#                     return Response({"error": f"Menu with ID {menu_id} does not exist"}, status=status.HTTP_404_NOT_FOUND)

#         return Response({"subtotal": subtotal}, status=status.HTTP_200_OK)

# def update_cart_total(user):
#     cart_items = Cart.objects.filter(User=user)
#     total = sum(item.Menu.Price * item.Quantity for item in cart_items)
#     for item in cart_items:
#         item.Cart_Total = item.Menu.Price * item.Quantity
#         item.save()
#     user.cart.update(Cart_Total=total)

# order-items api 
@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def cart_items_list(request):
    if request.method == 'GET':
        carts = Cart.objects.filter(User=request.user, is_active=True)
        serializer = CartSerializer(carts, many=True)
        return Response(serializer.data)
    
    elif request.method == 'POST':
        data = request.data
        print(request.data)
        menu_ids = data.get('menu_ids', [])
        quantities = data.get('quantities', [])
        
        if len(menu_ids) != len(quantities):
            return Response({"error": "The number of menu IDs must match the number of quantities"}, status=status.HTTP_400_BAD_REQUEST)

        subtotal = 0
        subtotal_details = []
        for i in range(len(menu_ids)):
            menu_id = parse_positive_integer(menu_ids[i])
            quantity = parse_positive_integer(quantities[i])
            if menu_id is None:
                return Response({'error': 'A valid menu item is required'}, status=status.HTTP_400_BAD_REQUEST)
            if quantity is None:
                return Response({'error': 'Quantity must be a positive integer'}, status=status.HTTP_400_BAD_REQUEST)
            menu = Menu.objects.filter(pk=menu_id).first()
            if menu is None:
                return Response({"error": f"Menu with ID {menu_id} does not exist"}, status=status.HTTP_404_NOT_FOUND)
            if not menu.IsAvailable:
                return Response({'error': f'{menu.foodname} is sold out'}, status=status.HTTP_409_CONFLICT)

            item_total = discounted_menu_price(menu) * quantity
            subtotal += item_total
            subtotal_details.append({"menu_id": menu_id, "quantity": quantity, "item_total": item_total})
            cart_item, created = Cart.objects.get_or_create(
                User=request.user, Menu=menu, is_active=True,
                defaults={'Quantity': quantity, 'Cart_Total': item_total},
            )
            cart_item.Quantity = quantity
            cart_item.Cart_Total = item_total
            cart_item.save()

        update_cart_items_total(request.user)

        return Response({"subtotal": subtotal, "subtotal_details": subtotal_details}, status=status.HTTP_200_OK)

def update_cart_items_total(user):
    return sum(Cart.objects.filter(User=user, is_active=True).values_list('Cart_Total', flat=True))
    # Cart_Total is a line total, so the subtotal is calculated from active rows.

# there are subtotal are added then all gst and shipping charges are added 
from decimal import Decimal

def discounted_menu_price(menu):
    return menu.Price * (Decimal('1') - (menu.Discount / Decimal('100')))


@api_view(['GET'])
@permission_classes([AllowAny])
def checkout_config(request):
    return Response({
        'shipping_charge': str(settings.SHIPPING_CHARGE),
        'gst_rate': str(settings.GST_RATE),
        'pincode_validation_enabled': bool(getattr(settings, 'DELIVERY_SERVICEABLE_PINCODES', set())),
    })

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def create_order(request):
    idempotency_key = str(request.headers.get('Idempotency-Key', '')).strip()[:64] or None
    if idempotency_key:
        existing_order = Order.objects.filter(idempotency_key=idempotency_key).first()
        if existing_order:
            if existing_order.UserID_id != request.user.pk:
                return Response({'error': 'Invalid idempotency key'}, status=status.HTTP_409_CONFLICT)
            return Response(OrderSerializer(existing_order).data, status=status.HTTP_200_OK)

    cart_items = list(Cart.objects.filter(User=request.user, is_active=True).select_related('Menu'))
    if not cart_items:
        return Response({"error": "Cart does not exist"}, status=status.HTTP_404_NOT_FOUND)

    address_id = parse_positive_integer(request.data.get('address_id'))
    if address_id is None:
        return Response({'error': 'A saved delivery address is required'}, status=status.HTTP_400_BAD_REQUEST)
    address = Address.objects.filter(pk=address_id, user=request.user).first()
    if address is None:
        return Response({'error': 'Delivery address does not exist'}, status=status.HTTP_404_NOT_FOUND)

    serviceable_pincodes = getattr(settings, 'DELIVERY_SERVICEABLE_PINCODES', set())
    if serviceable_pincodes and address.pincode not in serviceable_pincodes:
        return Response({'error': 'Delivery is not available at this postcode'}, status=status.HTTP_400_BAD_REQUEST)
    unavailable = [cart.Menu.foodname for cart in cart_items if not cart.Menu.IsAvailable]
    if unavailable:
        return Response({'error': f"Sold out: {', '.join(unavailable)}"}, status=status.HTTP_409_CONFLICT)
    
    shipping_charge = Decimal(str(settings.SHIPPING_CHARGE))
    gst_rate = Decimal(str(settings.GST_RATE))

    for cart in cart_items:
        cart.Cart_Total = discounted_menu_price(cart.Menu) * cart.Quantity
        cart.save(update_fields=['Cart_Total'])
    subtotal = sum((cart.Cart_Total for cart in cart_items), Decimal('0.00'))
    original_subtotal = sum((cart.Menu.Price * cart.Quantity for cart in cart_items), Decimal('0.00'))
    discount_amount = original_subtotal - subtotal
    total = subtotal + shipping_charge + (subtotal * gst_rate / 100)
    address_snapshot = {
        'id': address.pk,
        'address': address.address,
        'country': address.country,
        'state': address.state,
        'city': address.city,
        'pincode': address.pincode,
    }
    try:
        with transaction.atomic():
            order = Order.objects.create(
                UserID=request.user,
                CartID=cart_items[-1],  # retained for compatibility with existing records/API consumers
                ShippingCharge=shipping_charge,
                GST_rate=gst_rate,
                Subtotal=subtotal,
                DiscountAmount=discount_amount,
                Total=total,
                OrderStatus=Order.PENDING,
                delivery_address=address_snapshot,
                idempotency_key=idempotency_key,
            )
            OrderItem.objects.bulk_create([
                OrderItem(
                    Order=order,
                    Menu=cart.Menu,
                    Cart=cart,
                    Quantity=cart.Quantity,
                    FoodName=cart.Menu.foodname,
                    UnitPrice=cart.Menu.Price,
                    DiscountPercent=cart.Menu.Discount,
                    LineTotal=cart.Cart_Total,
                ) for cart in cart_items
            ])
    except IntegrityError:
        if idempotency_key:
            order = Order.objects.filter(idempotency_key=idempotency_key, UserID=request.user).first()
            if order:
                return Response(OrderSerializer(order).data, status=status.HTTP_200_OK)
        return Response({'error': 'Unable to create order; please retry'}, status=status.HTTP_409_CONFLICT)
    send_order_notification(
        order,
        'order-confirmation',
        f'Foodify order #{order.OrderID} received',
        f"Your order #{order.OrderID} was received. Total: ₹{order.Total}. Current status: {order.OrderStatus}.",
    )
    return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)


@transaction.atomic
def complete_order_cart(order):
    """Consume captured quantities exactly once, including on callback retries."""
    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.cart_consumed_at:
        return
    quantities = {}
    for cart_id, quantity in order.items.values_list('Cart_id', 'Quantity'):
        if cart_id:
            quantities[cart_id] = quantities.get(cart_id, 0) + quantity
    if quantities:
        for cart in Cart.objects.select_for_update().filter(pk__in=quantities, User=order.UserID, is_active=True):
            remaining = max(0, cart.Quantity - quantities[cart.pk])
            if remaining:
                cart.Quantity = remaining
                cart.Cart_Total = discounted_menu_price(cart.Menu) * remaining
                cart.save(update_fields=['Quantity', 'Cart_Total'])
            else:
                Cart.objects.filter(pk=cart.pk).update(is_active=False)
    elif order.CartID_id:
        # Legacy orders do not have OrderItem rows; retain compatibility without
        # touching any other active cart items.
        Cart.objects.filter(pk=order.CartID_id, User=order.UserID, is_active=True).update(is_active=False)
    Order.objects.filter(pk=order.pk).update(cart_consumed_at=timezone.now())


@api_view(['POST'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def create_payment(request):
    """Create a COD payment or a Stripe Checkout session for the user's order."""
    if not isinstance(request.data, Mapping):
        return Response({'error': 'Expected a JSON object'}, status=400)
    order_id = parse_positive_integer(request.data.get('order_id'))
    method = str(request.data.get('payment_method', '')).upper()
    if method not in ('COD', 'STRIPE'):
        return Response({'error': 'payment_method must be COD or STRIPE'}, status=status.HTTP_400_BAD_REQUEST)

    try:
        order = Order.objects.select_for_update().get(pk=order_id, UserID=request.user)
    except (Order.DoesNotExist, TypeError, ValueError):
        return Response({'error': 'Order does not exist'}, status=status.HTTP_404_NOT_FOUND)

    if order.OrderStatus == Order.CANCELLED:
        return Response({'error': 'Cancelled orders cannot accept payment'}, status=409)
    if Payment.objects.filter(Order=order, PaymentStatus=Payment.COMPLETED).exists():
        return Response({'error': 'This order has already been paid'}, status=409)

    if method == 'COD':
        payment, _ = Payment.objects.update_or_create(
            Order=order,
            defaults={
                'Total_amount': order.Total,
                'PaymentStatus': Payment.PENDING,
                'PaymentMethod': 'COD',
            },
        )
        PaymentHistory.objects.get_or_create(
            UserID=request.user,
            order=order,
            defaults={'payment_status': Payment.PENDING},
        )
        complete_order_cart(order)
        send_order_notification(order, 'payment-cod', f'Foodify payment for order #{order.OrderID}', f"Cash on Delivery is selected for order #{order.OrderID}. Amount due on delivery: ₹{order.Total}.")
        return Response({'message': 'Cash on delivery selected', 'order_id': order.OrderID, 'payment_id': payment.pk}, status=status.HTTP_201_CREATED)

    try:
        import stripe
        stripe.api_key = getattr(settings, 'STRIPE_SECRET_KEY', '')
        if not stripe.api_key:
            return Response({'error': 'Stripe is not configured on the server'}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        session = stripe.checkout.Session.create(
            mode='payment',
            payment_method_types=['card'],
            line_items=[{
                'price_data': {
                    'currency': 'inr',
                    'product_data': {'name': f'Foodify Order #{order.OrderID}'},
                    'unit_amount': int(order.Total * 100),
                },
                'quantity': 1,
            }],
            metadata={'order_id': str(order.OrderID)},
            success_url=f"{settings.PAYMENT_SUCCESS_URL}?order_id={order.OrderID}&session_id={{CHECKOUT_SESSION_ID}}",
            cancel_url=f"{settings.PAYMENT_CANCEL_URL}?order_id={order.OrderID}&session_id={{CHECKOUT_SESSION_ID}}",
        )
        Payment.objects.update_or_create(
            Order=order,
            defaults={'Total_amount': order.Total, 'PaymentStatus': Payment.PENDING, 'PaymentMethod': 'Stripe', 'TransactionID': session.id},
        )
        return Response({'checkout_url': session.url, 'session_id': session.id, 'order_id': order.OrderID}, status=status.HTTP_201_CREATED)
    except Exception as error:
        return Response({'error': f'Unable to start Stripe checkout: {error}'}, status=status.HTTP_502_BAD_GATEWAY)


@transaction.atomic
def stripe_payment_success(request):
    """Confirm a Stripe Checkout session, then clear the paid order's cart."""
    order_id = request.GET.get('order_id')
    session_id = request.GET.get('session_id')
    frontend_url = getattr(settings, 'FRONTEND_DOMAIN', 'http://localhost:3000')
    failure_url = f'{frontend_url}/payment?payment=failed&order_id={order_id or ""}'
    if not order_id or not session_id:
        return redirect(failure_url)

    try:
        import stripe
        stripe.api_key = getattr(settings, 'STRIPE_SECRET_KEY', '')
        session = stripe.checkout.Session.retrieve(session_id)
        metadata_order_id = str(getattr(session, 'metadata', {}).get('order_id', ''))
        if metadata_order_id != str(order_id) or getattr(session, 'payment_status', '') != 'paid':
            return redirect(failure_url)

        order = Order.objects.select_for_update().get(pk=order_id)
        expected_amount = int(order.Total * 100)
        if getattr(session, 'amount_total', None) != expected_amount or getattr(session, 'currency', '').lower() != 'inr':
            return redirect(failure_url)
        already_completed = Payment.objects.filter(Order=order, PaymentStatus=Payment.COMPLETED).exists()
        if already_completed:
            return redirect(f'{frontend_url}/order?payment=success&order_id={order.OrderID}')
        payment, _ = Payment.objects.update_or_create(
            Order=order,
            defaults={
                'Total_amount': order.Total,
                'PaymentStatus': Payment.COMPLETED,
                'PaymentMethod': 'Stripe',
                'TransactionID': session_id,
            },
        )
        PaymentHistory.objects.update_or_create(
            UserID=order.UserID,
            order=order,
            defaults={'payment_status': Payment.COMPLETED},
        )
        complete_order_cart(order)
        if not already_completed:
            send_order_notification(order, 'payment-completed', f'Foodify payment confirmed for order #{order.OrderID}', f"Payment for order #{order.OrderID} is complete. Amount paid: ₹{order.Total}.")
        return redirect(f'{frontend_url}/order?payment=success&order_id={order.OrderID}')
    except Exception:
        return redirect(failure_url)


@transaction.atomic
def stripe_payment_cancel(request):
    """Record a verified unpaid Stripe session as failed without clearing its cart."""
    frontend_url = getattr(settings, 'FRONTEND_DOMAIN', 'http://localhost:3000')
    order_id = request.GET.get('order_id', '')
    session_id = request.GET.get('session_id', '')
    try:
        import stripe
        stripe.api_key = getattr(settings, 'STRIPE_SECRET_KEY', '')
        order = Order.objects.select_for_update().get(pk=order_id)
        payment = Payment.objects.get(Order=order, PaymentMethod__iexact='Stripe', TransactionID=session_id)
        if payment.PaymentStatus == Payment.COMPLETED:
            return redirect(f'{frontend_url}/order?payment=success&order_id={order.pk}')
        session = stripe.checkout.Session.retrieve(session_id)
        session_order_id = str(getattr(session, 'metadata', {}).get('order_id', ''))
        if payment.PaymentStatus != Payment.COMPLETED and session_order_id == str(order.pk) and getattr(session, 'payment_status', '') != 'paid':
            payment.PaymentStatus = Payment.FAILED
            payment.save(update_fields=['PaymentStatus'])
            PaymentHistory.objects.update_or_create(
                UserID=order.UserID,
                order=order,
                defaults={'payment_status': Payment.FAILED},
            )
            send_order_notification(order, f'payment-failed-{session_id}', f"Foodify payment not completed for order #{order.pk}", f"Payment for order #{order.pk} was not completed. Your cart remains available so you can retry.")
    except Exception:
        # The browser's return URL is not proof of payment state; do not mutate an order
        # unless the provider session is verifiable and belongs to its stored order.
        pass
    return redirect(f'{frontend_url}/payment?payment=cancelled&order_id={order_id}')


# admin urls order  list out all user detailes

from rest_framework.permissions import IsAuthenticated, IsAdminUser


def optimized_order_queryset(queryset):
    """Load OrderSerializer relations in a bounded number of database queries."""
    return queryset.select_related('payment', 'CartID__Menu').prefetch_related(
        Prefetch('items', queryset=OrderItem.objects.select_related('Menu')),
    ).order_by('-OrderPlaceDateTime')


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def list_orders(request):
    if request.user.is_admin:  # Check if user is admin
        orders = optimized_order_queryset(Order.objects.all())
        serializer = OrderSerializer(orders, many=True)
        return Response(serializer.data)
    else:
        return Response({"error": "You don't have permission to access this resource."}, status=status.HTTP_403_FORBIDDEN)


# ----------------------------------------------------------------------------------------------------------


# import stripe
# from django.conf import settings  
# from django.shortcuts import redirect
# from django.views import View

# from .models import Payment

# stripe.api_key = settings.STRIPE_SECRET_KEY

# class CreateStripeCheckoutSessionView(View):
#     """
#     Create a checkout session and redirect the user to Stripe's checkout page
#     """

#     def post(self, request, *args, **kwargs):
#         price = Price.objects.get(id=self.kwargs["pk"])

#         checkout_session = stripe.checkout.Session.create(
#             payment_method_types=["card"],
#             line_items=[
#                 {
#                     "price_data": {
#                         "currency": "usd",
#                         "unit_amount": int(price.price) * 100,
#                         "product_data": {
#                             "name": price.product.name,
#                             "description": price.product.desc,
#                             "images": [
#                                 f"{settings.BACKEND_DOMAIN}/{price.product.thumbnail}"
#                             ],
#                         },
#                     },
#                     "quantity": price.product.quantity,
#                 }
#             ],
#             metadata={"product_id": price.product.id},
#             mode="payment",
#             success_url=settings.PAYMENT_SUCCESS_URL,
#             cancel_url=settings.PAYMENT_CANCEL_URL,
#         )
#         return redirect(checkout_session.url)
    

# from django.views.generic import TemplateView

# class SuccessView(TemplateView):
#     template_name = "products/success.html"

# class CancelView(TemplateView):
#     template_name = "products/cancel.html"



# --------------------------------------------------------------------------


#  user order api 

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def order_list_create_view(request):
    base_orders = Order.objects.all() if request.user.is_admin else Order.objects.filter(UserID=request.user)
    orders = optimized_order_queryset(base_orders)
    serializer = OrderSerializer(orders, many=True)
    return Response(serializer.data)

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def order_retrieve_update_destroy_view(request, pk):
    try:
        order = optimized_order_queryset(Order.objects.all()).get(pk=pk)
    except Order.DoesNotExist:
        return Response(status=404)

    if not request.user.is_admin and order.UserID_id != request.user.pk:
        return Response({'error': 'You do not have permission to access this order.'}, status=status.HTTP_403_FORBIDDEN)

    return Response(OrderSerializer(order).data)


@api_view(['PUT'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def change_order_status(request, order_id):
    try:
        order = Order.objects.select_for_update().get(pk=order_id)
    except Order.DoesNotExist:
        return Response({"error": "Order does not exist"}, status=status.HTTP_404_NOT_FOUND)

    if not request.user.is_admin:
        return Response({"error": "You don't have permission to perform this action"}, status=status.HTTP_403_FORBIDDEN)

    new_status = request.data.get('status')
    allowed_transitions = {
        Order.PENDING: {Order.CONFIRMED, Order.CANCELLED},
        Order.CONFIRMED: {Order.PREPARING, Order.CANCELLED},
        Order.PREPARING: {Order.OUT_FOR_DELIVERY, Order.CANCELLED},
        Order.OUT_FOR_DELIVERY: {Order.DELIVERED},
        Order.DELIVERED: set(),
        Order.CANCELLED: set(),
    }
    if new_status not in dict(Order.ORDER_STATUS_CHOICES):
        return Response({"error": "Invalid status provided"}, status=status.HTTP_400_BAD_REQUEST)
    if new_status == order.OrderStatus:
        return Response(OrderSerializer(order).data, status=status.HTTP_200_OK)
    if new_status not in allowed_transitions.get(order.OrderStatus, set()):
        return Response({"error": f"Cannot change an order from {order.OrderStatus} to {new_status}"}, status=status.HTTP_409_CONFLICT)

    order.OrderStatus = new_status
    order.status_updated_at = timezone.now()
    order.status_updated_by = request.user
    order.save(update_fields=['OrderStatus', 'status_updated_at', 'status_updated_by'])
    send_order_notification(order, f"status-{new_status.lower().replace(' ', '-')}", f"Foodify order #{order.OrderID} update", f"Your order #{order.OrderID} is now {new_status}.")
    return Response(OrderSerializer(order).data, status=status.HTTP_200_OK)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
@transaction.atomic
def cancel_order(request, order_id):
    try:
        order = Order.objects.select_for_update().get(UserID=request.user, pk=order_id)
    except Order.DoesNotExist:
        return Response({"error": "Order does not exist"}, status=status.HTTP_404_NOT_FOUND)

    if order.OrderStatus != Order.PENDING:
        return Response({"error": "Only pending orders can be cancelled"}, status=status.HTTP_409_CONFLICT)
    if getattr(order, 'payment', None) and order.payment.PaymentStatus == Payment.COMPLETED:
        return Response({"error": "This paid order cannot be cancelled online. Please contact support."}, status=status.HTTP_409_CONFLICT)

    order.OrderStatus = Order.CANCELLED
    order.status_updated_at = timezone.now()
    order.status_updated_by = request.user
    order.save(update_fields=['OrderStatus', 'status_updated_at', 'status_updated_by'])
    send_order_notification(order, 'status-cancelled', f"Foodify order #{order.OrderID} cancelled", f"Your order #{order.OrderID} has been cancelled.")
    return Response(OrderSerializer(order).data, status=status.HTTP_200_OK)


@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def order_support_requests(request):
    if request.method == 'GET':
        if not request.user.is_admin:
            return Response({'error': 'Administrator access required'}, status=status.HTTP_403_FORBIDDEN)
        requests = OrderSupportRequest.objects.select_related('order', 'user').order_by('-created_at')
        return Response([{
            'id': item.pk,
            'order_id': item.order_id,
            'customer_email': item.user.email,
            'message': item.message,
            'state': item.state,
            'created_at': item.created_at,
        } for item in requests])

    order_id = parse_positive_integer(request.data.get('order_id'))
    message = str(request.data.get('message', '')).strip()
    if not order_id or not message:
        return Response({'error': 'An order and a message are required'}, status=status.HTTP_400_BAD_REQUEST)
    if len(message) > 2000:
        return Response({'error': 'Message must be 2000 characters or fewer'}, status=status.HTTP_400_BAD_REQUEST)
    order = Order.objects.filter(pk=order_id, UserID=request.user).first()
    if not order:
        return Response({'error': 'Order does not exist'}, status=status.HTTP_404_NOT_FOUND)
    support_request = OrderSupportRequest.objects.create(order=order, user=request.user, message=message)
    return Response({'id': support_request.pk, 'order_id': order.pk, 'state': support_request.state, 'created_at': support_request.created_at}, status=status.HTTP_201_CREATED)


@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def favorites(request):
    if request.method == 'GET':
        menus = Menu.objects.filter(favorited_by__user=request.user).order_by('foodname')
        return Response(MenuSerializer(menus, many=True).data)
    menu_id = parse_positive_integer(request.data.get('menu_id'))
    if not menu_id:
        return Response({'error': 'A valid menu_id is required'}, status=status.HTTP_400_BAD_REQUEST)
    menu = Menu.objects.filter(pk=menu_id).first()
    if not menu:
        return Response({'error': 'Menu item does not exist'}, status=status.HTTP_404_NOT_FOUND)
    _, created = Favorite.objects.get_or_create(user=request.user, menu=menu)
    return Response(MenuSerializer(menu).data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


@api_view(['DELETE'])
@permission_classes([IsAuthenticated])
def favorite_detail(request, menu_id):
    deleted, _ = Favorite.objects.filter(user=request.user, menu_id=menu_id).delete()
    return Response(status=status.HTTP_204_NO_CONTENT if deleted else status.HTTP_404_NOT_FOUND)


