from decimal import Decimal
from rest_framework import serializers
from .models import Category, Menu, Cart, Order, OrderItem, Payment

class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = '__all__'

class MenuSerializer(serializers.ModelSerializer):
    CategoryName = serializers.CharField(source='CategoryName.Name')
    SalePrice = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = Menu
        # fields = '__all__'
        fields = ['MenuID', 'CategoryName', 'foodname', 'Description', 'CreatedAt', 'UpdateAt', 'Price', 'Discount', 'SalePrice', 'image', 'IsAvailable']

    def get_SalePrice(self, obj):
        return obj.Price * (1 - (obj.Discount / 100))

    def create(self, validated_data):
        category_name = validated_data.pop('CategoryName', None)
        category_name = category_name.get('Name') if isinstance(category_name, dict) else category_name
        category_instance, _ = Category.objects.get_or_create(Name=category_name)
        # print("catein*st: ", category_instance)
        validated_data['CategoryName'] = category_instance
        
        price = validated_data.get('Price', 0)
        discount = validated_data.get('Discount', 0)

        return super().create(validated_data)
    
    def update(self, instance, validated_data):
        category_name = validated_data.pop('CategoryName', None)
        if category_name:
            category_name = category_name.get('Name') if isinstance(category_name, dict) else category_name
            category_instance, _ = Category.objects.get_or_create(Name=category_name)
            instance.CategoryName = category_instance
        instance.foodname = validated_data.get('foodname', instance.foodname)
        instance.Description = validated_data.get('Description', instance.Description)
        instance.Price = validated_data.get('Price', instance.Price)  # Update Price
        instance.Discount = validated_data.get('Discount', instance.Discount)  # Update Discount
        instance.IsAvailable = validated_data.get('IsAvailable', instance.IsAvailable)

        instance.save()
        return instance

class CartItemSerializer(serializers.ModelSerializer):
    menu_item = MenuSerializer()

    class Meta:
        model = Cart
        fields = ['cart_item_id', 'menu_item', 'Quantity']

    def to_representation(self, instance):
        representation = super().to_representation(instance)
        representation['menu_item']['image'] = instance.menu_item.image_url
        return representation


class CartSerializer(serializers.ModelSerializer):
    class Meta:
        model = Cart
        exclude=['User']


        
class OrderItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        fields = ['OrderItemID', 'Menu', 'Cart', 'Quantity', 'FoodName', 'UnitPrice', 'DiscountPercent', 'LineTotal']



class OrderSerializer(serializers.ModelSerializer):
    Cart_Total = serializers.SerializerMethodField()
    FoodName = serializers.SerializerMethodField()
    FoodImage = serializers.SerializerMethodField()
    FoodQuantity = serializers.SerializerMethodField()
    items = OrderItemSerializer(many=True, read_only=True)
    PaymentStatus = serializers.SerializerMethodField()
    PaymentMethod = serializers.SerializerMethodField()

    class Meta:
        model = Order
        exclude = ('cart_consumed_at',)
    
    def get_Cart_Total(self, obj):
        return obj.Subtotal if obj.Subtotal else (obj.CartID.Cart_Total if obj.CartID else None)

    def get_FoodName(self, obj):
        items = list(obj.items.all())
        if items:
            return ', '.join(item.FoodName or (item.Menu.foodname if item.Menu_id else 'Menu item') for item in items)
        return obj.CartID.Menu.foodname if obj.CartID_id else None

    def get_FoodImage(self, obj):
        first_item = next(iter(obj.items.all()), None)
        menu = first_item.Menu if first_item and first_item.Menu_id else (obj.CartID.Menu if obj.CartID_id else None)
        if not menu or not menu.image:
            return None
        try:
            return menu.image.url
        except Exception:
            return str(menu.image)

    def get_FoodQuantity(self, obj):
        items = list(obj.items.all())
        if items:
            return sum(item.Quantity for item in items)
        return obj.CartID.Quantity if obj.CartID_id else 0

    def get_PaymentStatus(self, obj):
        try:
            return obj.payment.PaymentStatus
        except Payment.DoesNotExist:
            return None

    def get_PaymentMethod(self, obj):
        try:
            return obj.payment.PaymentMethod
        except Payment.DoesNotExist:
            return None

    def to_representation(self, instance):
        representation = super().to_representation(instance)
        subtotal = Decimal(str(representation.get('Cart_Total') or '0.0'))
        shipping_charge = Decimal(str(representation.get('ShippingCharge') or '0.0'))
        gst_rate = Decimal(str(representation.get('GST_rate') or '0.0')) / 100
        total = subtotal + shipping_charge + (subtotal * gst_rate)
        representation['Total'] = '{:.2f}'.format(total)
        representation['GST_amount'] = '{:.2f}'.format(subtotal * gst_rate)
        return representation

class PaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Payment
        fields = '__all__'


# ---------------------------------------------------------------------------------------------------------------------------
