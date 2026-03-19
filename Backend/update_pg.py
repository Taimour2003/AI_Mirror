import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'BackendManager.settings')
django.setup()

from django.db import connection

def add_column():
    with connection.cursor() as cursor:
        try:
            cursor.execute("ALTER TABLE messages ADD COLUMN is_summarized BOOLEAN DEFAULT FALSE;")
            print("✅ Column 'is_summarized' added successfully.")
        except Exception as e:
            if "already exists" in str(e).lower():
                print("ℹ️ Column 'is_summarized' already exists.")
            else:
                print(f"❌ Error: {e}")

if __name__ == '__main__':
    add_column()
