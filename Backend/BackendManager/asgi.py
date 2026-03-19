"""
ASGI config for AiMirrorBackend project.

It exposes the ASGI callable as a module-level variable named ``application``.

For more information on this file, see
https://docs.djangoproject.com/en/5.2/howto/deployment/asgi/
"""

import os
from django.core.asgi import get_asgi_application

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'BackendManager.settings')

# Initialize Django's ASGI application early to populate the app registry 
# BEFORE importing consumers/models
django_asgi_app = get_asgi_application()

from channels.auth import AuthMiddlewareStack
from channels.routing import ProtocolTypeRouter, URLRouter
from . import routing

application = ProtocolTypeRouter({
  "http": django_asgi_app,  # Standard HTTP requests go to Django
  
  # WebSocket connections go to our URLRouter
  "websocket": AuthMiddlewareStack(
      URLRouter(
        routing.websocket_urlpatterns
      )
    )
})
