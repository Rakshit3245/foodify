from asyncio.log import logger
from django.conf import settings
from django.shortcuts import get_object_or_404, render
from rest_framework.response import Response
from rest_framework import status
from rest_framework.views import APIView
from account.models import User
from account.permission import IsAdmin, IsUser
from account.serializers import AddressSerializer, CustomTokenObtainPairSerializer, UserChangePasswordSerializer, UserLoginSerializer, UserPasswordResetSerializer, UserProfileEditSerializer, UserProfileSerializer, UserRegistrationsSerializer
from django.contrib.auth import authenticate
from account.renderers import UserRenderer
from rest_framework_simplejwt.tokens import RefreshToken    
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework.permissions import IsAuthenticated
from rest_framework_simplejwt.authentication import JWTAuthentication
from django.contrib.sessions.backends.db import SessionStore
from django.contrib.auth import login
from .models import Address
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken
from django.contrib.auth import authenticate
from django.http import JsonResponse
from rest_framework.permissions import IsAuthenticated
from rest_framework.decorators import api_view, permission_classes
from django.contrib.auth.tokens import PasswordResetTokenGenerator
from django.core.mail import send_mail
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode



# manually toke create
def get_tokens_for_user(user):
    refresh = RefreshToken.for_user(user)

    return {
        'refresh': str(refresh),
        'access': str(refresh.access_token),
    }

# Create your views here.
class UserRegistionView(APIView):
    renderer_classes =[UserRenderer]
    def get_permissions(self):
        if self.request.method == 'POST':
            return []
        if self.request.method == 'GET':
            return [IsAuthenticated(), IsAdmin()]
        return [IsAuthenticated()]

    def post(self,request, format=None):
        serializer = UserRegistrationsSerializer(data=request.data)
        # authentication_class=[JWTAuthentication]
        if serializer.is_valid(raise_exception=True):
            serializer.save()    
            return Response({'msg':'Register successful'}, status=status.HTTP_201_CREATED)
        return Response(serializer.errors,status=status.HTTP_400_BAD_REQUEST)
    
    def get(self, request, format=None):
        users = User.objects.all()
        serializer = UserProfileSerializer(users, many=True)
        return Response(serializer.data)

    def put(self, request, format=None):
        user = request.user
        serializer = UserProfileSerializer(user, data=request.data)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    def delete(self, request, format=None):
        user = request.user
        user.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class LoginView(APIView):
    renderer_classes = [UserRenderer]
    def post(self, request):
        email = request.data.get("email")
        password = request.data.get("password")
        if not email or not password:
            raise AuthenticationFailed("Both email and password are required.")

        user = authenticate(email=email, password=password)

        if user is None:
            raise AuthenticationFailed("Invalid email or password.")

        access_token = AccessToken.for_user(user)
        refresh_token = RefreshToken.for_user(user)

        return Response({
            "access_token": str(access_token),
            "refresh_token": str(refresh_token),
        })
    
def check_session(request):
    access_token = request.session.get('access_token')
    refresh_token = request.session.get('refresh_token')
    return JsonResponse({'access_token': access_token, 'refresh_token': refresh_token})
    
def delete(self, request, format=None):
    user = request.user
    user.delete()
    return Response(status=status.HTTP_204_NO_CONTENT)


@api_view(['GET'])
@permission_classes([IsAuthenticated, IsAdmin])
def GetAllUser(request):
    if request.user.role == 'admin': 
        get_posts = User.objects.all()
        serializer = UserProfileSerializer(get_posts, many=True)
        return Response(serializer.data)
    else:
        return Response({"error": "Unauthorized access"}, status=status.HTTP_403_FORBIDDEN)
    

@api_view(['GET'])
@permission_classes([IsAuthenticated, IsAdmin])
def GetUser(request, user_id):
    try:
        user = User.objects.get(id=user_id)
        serializer = UserRegistrationsSerializer(user)
        return Response(serializer.data)
    except User.DoesNotExist:
        return Response({"Error": "The user does not exist"}, status=404)
    
@api_view(['PUT'])
@permission_classes([IsAuthenticated, IsAdmin])
def UpdateUser(request, user_id):
    try:
        user = User.objects.get(id=user_id)
        serializer = UserRegistrationsSerializer(user, data=request.data)
        if serializer.is_valid():
            serializer.save()
            return Response({"msg": "Update Successfully"},status=200)
        return Response(serializer.errors, status=400)
    except User.DoesNotExist:
        return Response({"Error": "The user does not exist"}, status=404)


@api_view(['DELETE'])
@permission_classes([IsAuthenticated, IsAdmin])
def DeleteUser(request, user_id):
    try:
        user = User.objects.get(id=user_id)
        user.delete()
        return Response({"Message": "User deleted successfully"}, status=204)
    except User.DoesNotExist:
        return Response({"Error": "The user does not exist"}, status=404)


class UserChangePasswordView(APIView):
    renderer_classes=[UserRenderer]
    permission_classes=[IsAuthenticated]
    def post(self,request,formate=None):
        serializer = UserChangePasswordSerializer(data=request.data , context={'user':request.user})
        if serializer.is_valid(raise_exception=True):
            return Response({'msg':'Password change successful'}, status=status.HTTP_200_OK)
        return Response(serializer.errors,status=status.HTTP_400_BAD_REQUEST)
    

class UserPasswordResetView(APIView):
  renderer_classes = [UserRenderer]
  def post(self, request, uid, token, format=None):
    serializer = UserPasswordResetSerializer(data=request.data, context={'uid':uid, 'token':token})
    serializer.is_valid(raise_exception=True)
    return Response({'msg':'Password Reset Successfully'}, status=status.HTTP_200_OK)


class ForgotPasswordView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        email = str(request.data.get('email', '')).strip().lower()
        user = User.objects.filter(email__iexact=email, is_active=True).first()
        # Return the same response for known and unknown addresses to avoid account enumeration.
        if user:
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = PasswordResetTokenGenerator().make_token(user)
            reset_url = f"{settings.FRONTEND_DOMAIN.rstrip('/')}/reset-password/{uid}/{token}"
            try:
                send_mail(
                    subject='Reset your Foodify password',
                    message=f"Use this link to choose a new password. It expires soon: {reset_url}",
                    from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', None),
                    recipient_list=[user.email],
                    fail_silently=False,
                )
            except Exception:
                # Keep the response generic even if the configured provider is down.
                logger.exception('Password reset email delivery failed')
        return Response({'msg': 'If an account exists for that email, a reset link has been sent.'}, status=status.HTTP_200_OK)
  
class DashboardView(APIView):
    permission_classes = [IsAuthenticated, IsUser]
    def get(self, request, format=None):
        user = request.user
        print(user)
        # Your dashboard view logic for users
        return Response({'msg': 'This is the user dashboard.'}, status=status.HTTP_200_OK)

class IndexPageView(APIView):
    permission_classes = [IsAuthenticated, IsAdmin]
    def get(self, request, format=None):
        # Your index page view logic for admins
        return Response({'msg': 'This is the admin index page.'}, status=status.HTTP_200_OK)

class LogoutView(APIView):
    permission_classes = (IsAuthenticated,)
    def post(self, request):
        try:
            refresh_token = request.data.get("refresh_token")
            if not refresh_token:
                return Response({'error': 'refresh_token is required'}, status=status.HTTP_400_BAD_REQUEST)
            token = RefreshToken(refresh_token)
            if str(token.get('user_id')) != str(request.user.pk):
                return Response({'error': 'Token does not belong to this user'}, status=status.HTTP_403_FORBIDDEN)
            token.blacklist()
            return Response(status=status.HTTP_205_RESET_CONTENT)
        except (TokenError, KeyError, TypeError, ValueError):
            return Response({'error': 'Invalid or expired refresh token'}, status=status.HTTP_400_BAD_REQUEST)



from rest_framework_simplejwt.views import TokenObtainPairView

class CustomTokenObtainPairView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer

# ------------------------------------------------------------------------------------------------------------------------------------

# user addess  is per user only show address 
@api_view(['GET'])
@permission_classes([IsAuthenticated])
def list_addresses(request):
    addresses = Address.objects.filter(user=request.user)
    serializer = AddressSerializer(addresses, many=True)
    return Response(serializer.data)

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def create_address(request):
    serializer = AddressSerializer(data=request.data)
    if serializer.is_valid():
        serializer.save(user=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)
    return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

@api_view(['GET', 'PUT', 'DELETE'])
@permission_classes([IsAuthenticated])
def address_detail(request, pk):
    try:
        address = Address.objects.get(pk=pk, user=request.user)
    except Address.DoesNotExist:
        return Response(status=status.HTTP_404_NOT_FOUND)

    if request.method == 'GET':
        serializer = AddressSerializer(address)
        return Response(serializer.data)

    elif request.method == 'PUT':
        serializer = AddressSerializer(address, data=request.data)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    elif request.method == 'DELETE':
        address.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
    
# if admin is views to all user are address vies

from rest_framework.permissions import IsAuthenticated, IsAdminUser
@api_view(['GET'])
@permission_classes([IsAdminUser])
def list_all_addresses(request):
    addresses = Address.objects.all()
    serializer = AddressSerializer(addresses, many=True)
    return Response(serializer.data)
    


class UserProfileView(APIView):
    renderer_classes = [UserRenderer]
    permission_classes = [IsAuthenticated]

    def get(self, request, format=None):
        user = request.user

        # Retrieve user data
        user_serializer = UserProfileSerializer(user)       
        address = Address.objects.filter(user=user).first()

        if address:
            address_serializer = AddressSerializer(address)
            address_data = address_serializer.data
        else:
            address_data = {}

        profile_data = {
            'user': user_serializer.data,
            'address': address_data
        }

        return Response(profile_data, status=status.HTTP_200_OK)

    def patch(self, request, format=None):
        serializer = UserProfileEditSerializer(request.user, data=request.data, partial=True)
        if serializer.is_valid():
            user = serializer.save()
            return Response({'name': user.name, 'phone_number': user.phone_number}, status=status.HTTP_200_OK)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    def post(self, request, format=None):
        user = request.user

        # Create address
        address_serializer = AddressSerializer(data=request.data)
        if address_serializer.is_valid():
            address_serializer.save(user=user)
            return Response(address_serializer.data, status=status.HTTP_201_CREATED)
        return Response(address_serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    def put(self, request, format=None):
        user = request.user

        # Update address
        address = Address.objects.filter(user=user).first()
        if address:
            address_serializer = AddressSerializer(instance=address, data=request.data)
            if address_serializer.is_valid():
                address_serializer.save()

                # Fetch updated user data
                user_serializer = UserProfileSerializer(user)
                profile_data = {
                    'user': user_serializer.data,
                    'address': address_serializer.data
                }

                return Response(profile_data, status=status.HTTP_200_OK)
            return Response(address_serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        else:
            return Response({'error': 'Address does not exist'}, status=status.HTTP_404_NOT_FOUND)

    def delete(self, request, format=None):
        user = request.user

        # Delete address
        address = Address.objects.filter(user=user).first()
        if address:
            address.delete()
            return Response({'message': 'Address deleted successfully'}, status=status.HTTP_204_NO_CONTENT)
        else:
            return Response({'error': 'Address does not exist'}, status=status.HTTP_404_NOT_FOUND)
