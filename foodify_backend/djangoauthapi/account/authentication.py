from rest_framework_simplejwt.authentication import JWTAuthentication
from .serializers import CustomTokenObtainPairSerializer

class CustomJWTAuthentication(JWTAuthentication):
    def get_serializer(self):
        return CustomTokenObtainPairSerializer