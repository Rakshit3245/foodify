from django.contrib import admin

from food.models import Cart, Category, Menu, Order, OrderItem, Payment, PaymentHistory

# Register your models here.
admin.site.register(Menu)
admin.site.register(Category)
admin.site.register(Order)
admin.site.register(OrderItem)
admin.site.register(Cart)
admin.site.register(Payment)
admin.site.register(PaymentHistory)


