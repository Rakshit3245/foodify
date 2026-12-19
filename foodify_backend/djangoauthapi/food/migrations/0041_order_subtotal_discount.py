from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ('food', '0040_cart_is_active'),
    ]

    operations = [
        migrations.AddField(
            model_name='order',
            name='Subtotal',
            field=models.DecimalField(decimal_places=2, default=0, max_digits=10),
        ),
        migrations.AddField(
            model_name='order',
            name='DiscountAmount',
            field=models.DecimalField(decimal_places=2, default=0, max_digits=10),
        ),
    ]
