from django.urls import path


from django.urls import path
from .views import (
    cart_items_list,
    create_order,
    food_list_by_category_id_view,
    food_list_create_view,
    food_list_search_view,
    food_retrieve_update_destroy_view,
    category_list_create_view,
    category_retrieve_update_destroy_view,
    list_orders,
    order_list_create_view,
    order_retrieve_update_destroy_view,
    food_create_view,
    order_list_create_view,
)
from food import views


urlpatterns = [
    path('checkout-config/', views.checkout_config, name='checkout-config'),
    path('notifications/<int:notification_id>/retry/', views.retry_order_notification, name='retry-order-notification'),
    path('favorites/', views.favorites, name='favorites'),
    path('favorites/<int:menu_id>/', views.favorite_detail, name='favorite-detail'),
    # Food URLs
    path('menu/', food_list_create_view, name='food-list-create'),
    path('menu/create/', food_create_view, name='food-create'),
    path('menu/<int:pk>/', food_retrieve_update_destroy_view, name='food-retrieve-update-destroy'),
    path('menu/update/<int:pk>/', food_retrieve_update_destroy_view, name='food-update'),
    path('menu/delete/<int:pk>/', food_retrieve_update_destroy_view, name='food-delete'),

    path('food-by-category-id/', food_list_by_category_id_view, name='food-list-by-category-id'),
    path('food-by-category-id/<int:pk>/', food_list_by_category_id_view, name='food-list-by-category-id'),

    path('food/search/<str:foodname>/', food_list_search_view, name='food-search'),

    # Category URLs
    path('categories/', category_list_create_view, name='category-list-create'),
    path('categories/create/', category_list_create_view, name='category-list-create'),
    path('categories/update/<int:pk>/', category_retrieve_update_destroy_view, name='category-list-create'),
    path('categories/delete/<int:pk>/', category_retrieve_update_destroy_view, name='category-list-create'),
    path('categories/<int:pk>/', category_retrieve_update_destroy_view, name='category-retrieve-update-destroy'),

    # Order URLs
    path('orders/', order_list_create_view, name='order-list-create'),
    # path('orders/<int:pk>/', order_detail_view, name='order-detail'),
    path('orders/create/', order_list_create_view, name='order-retrieve-update-destroy'),
    path('orders/update/<int:pk>/', order_retrieve_update_destroy_view , name='order-retrieve-update-destroy'),
    path('orders/delete/<int:pk>/', order_retrieve_update_destroy_view, name='order-retrieve-update-destroy'),


  # user order api

  path('order/', views.create_order),
  # path('order_items/<int:pk>/', views.order_item_detail),
    
  path('orders/<int:order_id>/change-status/', views.change_order_status, name='change_order_status'),
  path('orders/<int:order_id>/cancel/', views.cancel_order, name='cancel_order'),
  path('support/requests/', views.order_support_requests, name='order-support-requests'),

  # cart
  path('carts/', views.cart_list, name='cart_list_create'),
  path('carts/<int:pk>/', views.cart_detail, name='cart_retrieve_update_destroy'),
  # Backwards-compatible aliases used by older frontend components.
  path('cart/create/', views.cart_list, name='cart_create_legacy'),
  path('cart/<str:action>/<int:pk>/', views.cart_detail, name='cart_action_legacy'),
  path('cart/items/', cart_items_list, name='cart_items_list'),


  
    # path("create-checkout-session/<int:pk>/",CreateStripeCheckoutSessionView.as_view(),name="create-checkout-session",),
    # path("success/", SuccessView.as_view(), name="success"),
    # path("cancel/", CancelView.as_view(), name="cancel"),

  #  checkout create order 
  path('create_order/', create_order, name='create_order'),
  path('payments/', views.create_payment, name='create_payment'),

  # list out all oder details in admin
  path('orderlist/', list_orders, name='list_orders'),
]



