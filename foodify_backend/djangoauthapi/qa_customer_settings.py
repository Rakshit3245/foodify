"""Isolated customer verification settings. Never uses the application database."""
from djangoauthapi.settings import *  # noqa: F403

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': BASE_DIR / '.qa' / 'customer.sqlite3',
    }
}
SECRET_KEY = 'local-customer-verification-only'
ALLOWED_HOSTS = ['127.0.0.1', 'localhost', 'testserver']
STRIPE_SECRET_KEY = ''
EMAIL_BACKEND = 'django.core.mail.backends.console.EmailBackend'
FRONTEND_DOMAIN = 'http://localhost:3000'
PAYMENT_SUCCESS_URL = 'http://127.0.0.1:8000/success/'
PAYMENT_CANCEL_URL = 'http://127.0.0.1:8000/cancel/'

