"""Create a disposable catalog without importing any customer data."""
import os
import sqlite3
from decimal import Decimal

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'qa_customer_settings')
import django
django.setup()
from django.conf import settings
from food.models import Category, Menu

with sqlite3.connect(f'file:{settings.BASE_DIR / "db.sqlite3"}?mode=ro', uri=True) as source:
    rows = source.execute('SELECT m.foodname, m.Description, m.Price, m.Discount, m.image, c.Name FROM food_menu m JOIN food_category c ON m.CategoryName_id = c.ID').fetchall()
for name, description, price, discount, image, category in rows:
    group, _ = Category.objects.get_or_create(Name=category)
    Menu.objects.get_or_create(foodname=name, CategoryName=group, defaults={
        'Description': description, 'Price': price, 'Discount': discount, 'image': image,
    })
group, _ = Category.objects.get_or_create(Name='Gujarati Dishes')
for name, price, discount in [('QA Dhokla', '100.00', '10.00'), ('QA Thali', '200.00', '25.00')]:
    Menu.objects.get_or_create(foodname=name, CategoryName=group, defaults={
        'Description': 'Disposable customer verification item',
        'Price': Decimal(price), 'Discount': Decimal(discount),
    })
print(f'Isolated catalog ready: {Menu.objects.count()} items. No existing customers imported.')
