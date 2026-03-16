from django.urls import path
from .views import UpdateProfileView

app_name = "common"

urlpatterns = [
    path("update-profile/", UpdateProfileView.as_view(), name="update-profile"),
]
