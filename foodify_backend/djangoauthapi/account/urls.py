from django.urls import path,include
from account.serializers import UserChangePasswordSerializer
from account.views import DashboardView, ForgotPasswordView, IndexPageView, LoginView, UserChangePasswordView, UserPasswordResetView, UserProfileView, UserRegistionView
from . import views



urlpatterns = [

    
   # USER API
    path('register/', UserRegistionView.as_view(), name="register"),
    path('login/', LoginView.as_view(), name="login"),
    path('forgot-password/', ForgotPasswordView.as_view(), name='forgot-password'),
    path('reset-password/<str:uid>/<str:token>/', UserPasswordResetView.as_view(), name='reset-password'),
    path('logout/', views.LogoutView.as_view(), name ='logout'),
    path('get-all-user/',views.GetAllUser),
    path('Profile/', UserProfileView.as_view(), name="Profile"),
    path('changepasssword/', UserChangePasswordView.as_view(), name="changepassword"),
    path('deshboard/', DashboardView.as_view(), name='desgboardview'),
    path('index/', IndexPageView.as_view(), name='indexview'),
   
   # USER API
    path('get-user/<int:user_id>/',views.GetUser),
    path('get-user/update/<int:user_id>/',views.UpdateUser),
    path('get-user/delete/<int:user_id>/',views.DeleteUser),

    # address api

    path('addresses/', views.list_addresses),
    path('addresses/create/', views.create_address),
    path('addresses/<int:pk>/', views.address_detail),
    path('addresses/update/<int:pk>/', views.address_detail),
    path('addresses/delete/<int:pk>/', views.address_detail),

    path('addresslist/', views.list_all_addresses, name='list_all_addresses'),
]
