"""
ASGI config for AiMirrorBackend project.

It exposes the ASGI callable as a module-level variable named ``application``.

For more information on this file, see
https://docs.djangoproject.com/en/5.2/howto/deployment/asgi/
"""

import os
from django.core.asgi import get_asgi_application
from channels.auth import AuthMiddlewareStack
from channels.routing import ProtocolTypeRouter, URLRouter
from . import routing

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'AiMirrorBackend.settings')

# Initialize Django's ASGI application
django_asgi_app = get_asgi_application()

application = ProtocolTypeRouter({
  "http": django_asgi_app,  # Standard HTTP requests go to Django
  
  # WebSocket connections go to our URLRouter
  "websocket": AuthMiddlewareStack(
      URLRouter(
        routing.websocket_urlpatterns
      )
    )
})
