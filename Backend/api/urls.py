# from django.urls import path
# from .views import RegisterView, ProtectedView
# from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

# urlpatterns = [
#     path('register/', RegisterView.as_view(), name='register'),
#     path('token/', TokenObtainPairView.as_view(), name='token_obtain_pair'),   # POST username, password -> tokens
#     path('token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
#     path('protected/', ProtectedView.as_view(), name='protected'),
# ]
from django.urls import path
from .views import RegisterView, ProtectedView, HelloView
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

urlpatterns = [
    path('register/', RegisterView.as_view(), name='register'),
    path('protected/', ProtectedView.as_view(), name='protected'),

    # JWT endpoints provided by SimpleJWT
    path('token/', TokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
]
