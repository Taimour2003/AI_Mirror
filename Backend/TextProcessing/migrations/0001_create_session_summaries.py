from django.conf import settings
from django.db import migrations


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.RunSQL(
            sql="""
            CREATE TABLE IF NOT EXISTS session_summaries (
                id BIGSERIAL PRIMARY KEY,
                session_id UUID UNIQUE NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
                user_id INTEGER NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
                summary TEXT NOT NULL,
                dominant_emotion VARCHAR(100) NOT NULL,
                emotion_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
                embedded BOOLEAN NOT NULL DEFAULT FALSE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
            """,
            reverse_sql="DROP TABLE IF EXISTS session_summaries;",
        )
    ]
