from django.test import TestCase, override_settings
from django.core import mail
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from django.contrib.auth.tokens import PasswordResetTokenGenerator
import time
from rest_framework.test import APITestCase
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from account.models import User


class LogoutApiTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(email="logout@example.com", name="Logout", password="Pass12345", phone_number="9000000091", role="user")

    def test_logout_blacklists_the_current_users_refresh_token(self):
        refresh = RefreshToken.for_user(self.user)
        self.client.force_authenticate(user=self.user)
        response = self.client.post("/api/user/logout/", {"refresh_token": str(refresh)}, format="json")
        self.assertEqual(response.status_code, 205)
        with self.assertRaises(TokenError):
            RefreshToken(str(refresh))

    def test_logout_rejects_another_users_refresh_token(self):
        other = User.objects.create_user(email="other-logout@example.com", name="Other", password="Pass12345", phone_number="9000000092", role="user")
        refresh = RefreshToken.for_user(other)
        self.client.force_authenticate(user=self.user)
        response = self.client.post("/api/user/logout/", {"refresh_token": str(refresh)}, format="json")
        self.assertEqual(response.status_code, 403)

    def test_logout_requires_a_refresh_token(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.post("/api/user/logout/", {}, format="json")
        self.assertEqual(response.status_code, 400)


class AccountRecoveryAndProfileTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(email="recovery@example.com", name="Recovery User", password="Pass12345", phone_number="9000000093", role="user")

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend", FRONTEND_DOMAIN="http://localhost:3000")
    def test_forgot_password_sends_a_secure_reset_link(self):
        response = self.client.post("/api/user/forgot-password/", {"email": self.user.email}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("/reset-password/", mail.outbox[0].body)

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_unknown_email_gets_same_forgot_password_response(self):
        known = self.client.post("/api/user/forgot-password/", {"email": self.user.email}, format="json")
        unknown = self.client.post("/api/user/forgot-password/", {"email": "missing@example.com"}, format="json")
        self.assertEqual(known.status_code, unknown.status_code)
        self.assertEqual(known.data, unknown.data)

    def test_reset_requires_valid_token_and_changes_password(self):
        uid = urlsafe_base64_encode(force_bytes(self.user.pk))
        token = PasswordResetTokenGenerator().make_token(self.user)
        response = self.client.post(f"/api/user/reset-password/{uid}/{token}/", {"password": "N3w-Secure!Foodify", "password2": "N3w-Secure!Foodify"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password("N3w-Secure!Foodify"))
        invalid = self.client.post(f"/api/user/reset-password/{uid}/bad-token/", {"password": "N3w-Another!Foodify", "password2": "N3w-Another!Foodify"}, format="json")
        self.assertEqual(invalid.status_code, 400)

    @override_settings(PASSWORD_RESET_TIMEOUT=1)
    def test_reset_token_expires(self):
        uid = urlsafe_base64_encode(force_bytes(self.user.pk))
        token = PasswordResetTokenGenerator().make_token(self.user)
        time.sleep(2.1)
        response = self.client.post(f"/api/user/reset-password/{uid}/{token}/", {"password": "N3w-Secure!Foodify", "password2": "N3w-Secure!Foodify"}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_profile_customer_can_update_own_name_and_phone_only(self):
        self.client.force_authenticate(user=self.user)
        response = self.client.patch("/api/user/Profile/", {"name": "Updated Name", "phone_number": "9000000094", "role": "admin"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual(self.user.name, "Updated Name")
        self.assertEqual(self.user.phone_number, "9000000094")
        self.assertEqual(self.user.role, "user")
