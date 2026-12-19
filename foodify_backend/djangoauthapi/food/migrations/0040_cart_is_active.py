from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ('food', '0039_order_created_at'),
    ]

    operations = [
        migrations.AddField(
            model_name='cart',
            name='is_active',
            field=models.BooleanField(default=True),
        ),
    ]
