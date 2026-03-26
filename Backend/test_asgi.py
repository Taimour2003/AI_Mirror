import os
import django
import sys
import traceback

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'BackendManager.settings')
django.setup()

try:
    from BackendManager.asgi import application
    print("✅ ASGI application loaded successfully!")
except Exception as e:
    print(f"❌ ASGI load error: {e}")
    traceback.print_exc()
