from rest_framework import serializers
from account.models import Address, User
from django.utils.encoding import smart_str, force_bytes, DjangoUnicodeDecodeError
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from django.contrib.auth.tokens import PasswordResetTokenGenerator
from django.contrib.auth.password_validation import validate_password

# from account.utils import Util


class UserRegistrationsSerializer(serializers.ModelSerializer):
    password2 =serializers.CharField(style={'input_type':"password"} ,write_only=True)

    class Meta:
        model =User
        fields=['email','name','password','password2','phone_number','role']
        extra_kwargs={
            'password':{'write_only':True}
        }

        # validations 

    def validate(self,attrs):
        password =attrs.get("password")
        password2 =attrs.get("password2")
        if password != password2:
            raise serializers.ValidationError("password and confirm password is not match")
        
        return attrs
    
    def create(self, validdate_data):
        # Public registration must never be able to create an administrator.
        validdate_data['role'] = 'user'
        return User.objects.create_user(**validdate_data)
    

    # loginmodel

class UserLoginSerializer(serializers.ModelSerializer):
    email=serializers.EmailField(max_length=255)
    class Meta:
        model =User
        # exclude = ['email', 'password'] 
        fields=['email','password'] 
        
class AddressSerializer(serializers.ModelSerializer):
    class Meta:
        model = Address
        fields = ['address', 'country', 'state', 'city', 'pincode', 'id']

class UserProfileSerializer(serializers.ModelSerializer):
    address = AddressSerializer(source='address_set', many=True, read_only=True)
    
    class Meta:
        model =User
        fields = ['id', 'email', 'name', 'phone_number','password','role','address']
        extra_kwargs = {'password': {'write_only': True, 'required': False}}


class UserProfileEditSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['name', 'phone_number']


class UserChangePasswordSerializer(serializers.ModelSerializer):
    password =serializers.CharField(max_length=255, style={'input_type':'password'}, write_only=True)
    password2 =serializers.CharField(max_length=255, style={'input_type':'password'}, write_only=True)

    class Meta:
        model =User
        fields=['password','password2']
        
    def validate(self,attrs):
        password = attrs.get('password')
        password2 = attrs.get('password2')
        user = self.context.get('user')
        if password != password2:
            raise serializers.ValidationError("password and confirm password is not match")
        user.set_password(password)
        user.save()       
        return attrs

        

class UserPasswordResetSerializer(serializers.Serializer):
  password = serializers.CharField(max_length=255, style={'input_type':'password'}, write_only=True)
  password2 = serializers.CharField(max_length=255, style={'input_type':'password'}, write_only=True)

  class Meta:
    model =User
    fields = ['password', 'password2']

  def validate(self, attrs):
    try:
      password = attrs.get('password')
      password2 = attrs.get('password2')
      uid = self.context.get('uid')
      token = self.context.get('token')
      if password != password2:
        raise serializers.ValidationError("Password and Confirm Password doesn't match")
      id = smart_str(urlsafe_base64_decode(uid))
      user = User.objects.get(id=id)
      if not PasswordResetTokenGenerator().check_token(user, token):
        raise serializers.ValidationError('Token is not Valid or Expired')
      validate_password(password, user=user)
      user.set_password(password)
      user.save()
      return attrs
    except (DjangoUnicodeDecodeError, User.DoesNotExist, TypeError, ValueError):
      raise serializers.ValidationError('Token is not Valid or Expired')
    



from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    # Customize the token payload here
    def validate(self, attrs):
        data = super().validate(attrs)
        # Add custom payload fields
        data['custom_field'] = 'custom_value'
        return data
  
    






    


