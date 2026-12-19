from django.db import models
from decimal import Decimal
from django.contrib.auth.models import User
from cloudinary.models import CloudinaryField
from django.conf import settings
from cloudinary.uploader import upload

class Category(models.Model):
    ID = models.AutoField(primary_key=True)
    Name = models.CharField(max_length=255)
    CreatedAt = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.Name

class Menu(models.Model):
    MenuID = models.AutoField(primary_key=True)
    CategoryName = models.ForeignKey(Category, on_delete=models.CASCADE)
    foodname = models.CharField(max_length=255)
    Description = models.TextField()
    CreatedAt = models.DateTimeField(auto_now_add=True)
    UpdateAt = models.DateTimeField(auto_now=True)
    Price = models.DecimalField(max_digits=10, decimal_places=2)
    Discount = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    IsAvailable = models.BooleanField(default=True)
    image = CloudinaryField('image/fooditems/', null=True, blank=True)

    def __str__(self):
        return self.foodname


class Cart(models.Model):
    CartID = models.AutoField(primary_key=True)
    Menu = models.ForeignKey(Menu, on_delete=models.CASCADE)
    User = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='cart')
    Quantity = models.PositiveIntegerField(default=0)
    Cart_Total = models.DecimalField(max_digits=10, decimal_places=2)
    # Completed carts remain stored so historical orders keep their line total.
    # Only active carts are shown/used for a new checkout.
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=['User', 'is_active'], name='cart_owner_active_idx')]

    
    def __str__(self):
        return f"Cart ID: {self.CartID}"


        
class OrderItem(models.Model):
    OrderItemID = models.AutoField(primary_key=True)
    Order = models.ForeignKey('Order', on_delete=models.CASCADE, null=True, blank=True, related_name='items')
    Menu = models.ForeignKey(Menu, on_delete=models.SET_NULL, null=True, blank=True)
    Cart = models.ForeignKey(Cart, on_delete=models.SET_NULL, null=True, blank=True)
    Quantity = models.PositiveIntegerField()
    FoodName = models.CharField(max_length=255, blank=True)
    UnitPrice = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    DiscountPercent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    LineTotal = models.DecimalField(max_digits=10, decimal_places=2, default=0)

    def subtotal(self):
        return self.LineTotal or (self.Menu.Price * self.Quantity if self.Menu_id else Decimal('0.00'))

    def __str__(self):
        return f"OrderItem ID: {self.OrderItemID}"
    
class Order(models.Model):
    PENDING = 'Pending'
    CONFIRMED = 'Confirmed'
    PREPARING = 'Preparing'
    OUT_FOR_DELIVERY = 'Out for delivery'
    DELIVERED = 'Delivered'
    CANCELLED = 'Cancelled'
    
    ORDER_STATUS_CHOICES = [
        (PENDING, PENDING),
        (CONFIRMED, CONFIRMED),
        (PREPARING, PREPARING),
        (OUT_FOR_DELIVERY, OUT_FOR_DELIVERY),
        (DELIVERED, DELIVERED),
        (CANCELLED, CANCELLED),
    ]
    OrderID = models.AutoField(primary_key=True)
    UserID = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    CartID = models.ForeignKey(Cart, on_delete=models.SET_NULL, null=True, blank=True)
    ShippingCharge = models.DecimalField(max_digits=10, decimal_places=2, default=30)
    GST_rate = models.DecimalField(max_digits=10, decimal_places=2, default=18)
    Subtotal = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    DiscountAmount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    Total = models.DecimalField(max_digits=10, decimal_places=2)
    OrderPlaceDateTime = models.DateTimeField(auto_now_add=True)
    OrderStatus = models.CharField(max_length=50, choices=ORDER_STATUS_CHOICES, default='Pending')
    created_at = models.DateTimeField(auto_now_add=True)
    delivery_address = models.JSONField(default=dict, blank=True)
    idempotency_key = models.CharField(max_length=64, unique=True, null=True, blank=True)
    cart_consumed_at = models.DateTimeField(null=True, blank=True)
    status_updated_at = models.DateTimeField(null=True, blank=True)
    status_updated_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='order_status_updates')

    class Meta:
        indexes = [
            models.Index(fields=['-OrderPlaceDateTime'], name='order_recent_idx'),
            models.Index(fields=['UserID', '-OrderPlaceDateTime'], name='order_owner_recent_idx'),
        ]
    
    def save(self, *args, **kwargs):
        if self.CartID_id:
            subtotal = self.Subtotal or self.CartID.Cart_Total
            self.Subtotal = subtotal
            self.Total = subtotal + self.ShippingCharge + (subtotal * self.GST_rate / 100)
        super().save(*args, **kwargs)
    
    def __str__(self):
        return f"Order ID: {self.OrderID}"
    
 
class Payment(models.Model):
    PENDING = "Pending"
    COMPLETED = "Completed"
    FAILED = "Failed"

    STATUS_CHOICES = (
        (PENDING, "Pending"),
        (COMPLETED, "Completed"),
        (FAILED, "Failed"),
    )
    Order = models.OneToOneField(Order, on_delete=models.CASCADE)
    TransactionID = models.CharField(max_length=100, default='', null=True)
    Total_amount = models.DecimalField(max_digits=10, decimal_places=2)
    PaymentStatus = models.CharField(max_length=10, choices=STATUS_CHOICES, default=PENDING)
    PaymentMethod = models.CharField(max_length=50, default='COD')

    def __str__(self):
        return f"Payment for Order ID: {self.Order.OrderID}"
    

class PaymentHistory(models.Model):
    PENDING = "Pending"
    COMPLETED = "Completed"
    FAILED = "Failed"

    STATUS_CHOICES = (
        (PENDING, ("pending")),
        (COMPLETED, ("completed")),
        (FAILED, ("failed")),
    )
    UserID = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    order = models.ForeignKey(Order, on_delete=models.CASCADE)
    OrderItemID = models.AutoField(primary_key=True)
    payment_status = models.CharField(max_length=10, choices=STATUS_CHOICES, default=PENDING)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __int__(self):
        return self.pk


class OrderNotification(models.Model):
    PENDING = 'Pending'
    SENT = 'Sent'
    FAILED = 'Failed'
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='notifications')
    event_type = models.CharField(max_length=80)
    recipient = models.EmailField()
    subject = models.CharField(max_length=255)
    message = models.TextField()
    state = models.CharField(max_length=10, default=PENDING, choices=[(PENDING, PENDING), (SENT, SENT), (FAILED, FAILED)])
    attempts = models.PositiveIntegerField(default=0)
    last_error = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    sent_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['order', 'event_type'], name='unique_order_notification_event')]


class OrderSupportRequest(models.Model):
    OPEN = 'Open'
    RESOLVED = 'Resolved'
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name='support_requests')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='order_support_requests')
    message = models.TextField(max_length=2000)
    state = models.CharField(max_length=20, default=OPEN, choices=[(OPEN, OPEN), (RESOLVED, RESOLVED)])
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=['-created_at'], name='support_recent_idx')]


class Favorite(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='food_favorites')
    menu = models.ForeignKey(Menu, on_delete=models.CASCADE, related_name='favorited_by')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['user', 'menu'], name='unique_user_menu_favorite')]


