from django.contrib.auth import authenticate, login
import jwt
from djangoauthapi import settings
from .models import JWTToken

class JWTAuthenticationMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        jwt_token = request.session.get('jwt_token')
        if jwt_token:
            try:
                token_data = jwt.decode(jwt_token, settings.SECRET_KEY)
                user_id = token_data['user_id']
                user = JWTToken.objects.get(user_id=user_id)
                request.user = user.user
            except (jwt.ExpiredSignatureError, jwt.InvalidTokenError, JWTToken.DoesNotExist):
                request.user = None
        else:
            request.user = None

        response = self.get_response(request)
        return response
