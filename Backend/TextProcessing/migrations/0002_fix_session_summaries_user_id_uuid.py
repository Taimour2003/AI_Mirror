from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ("textProcessing", "0001_create_session_summaries"),
    ]

    operations = [
        migrations.RunSQL(
            sql="""
            DO $$
            DECLARE
                col_type text;
            BEGIN
                SELECT data_type INTO col_type
                FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND table_name = 'session_summaries'
                  AND column_name = 'user_id';

                IF col_type IS NOT NULL AND col_type <> 'uuid' THEN
                    DROP TABLE IF EXISTS public.session_summaries;

                    CREATE TABLE public.session_summaries (
                        id BIGSERIAL PRIMARY KEY,
                        session_id UUID UNIQUE NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
                        user_id INTEGER NOT NULL REFERENCES public.auth_user(id) ON DELETE CASCADE,
                        summary TEXT NOT NULL,
                        dominant_emotion VARCHAR(100) NOT NULL,
                        emotion_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
                        embedded BOOLEAN NOT NULL DEFAULT FALSE,
                        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                    );
                END IF;
            END $$;
            """,
            reverse_sql=migrations.RunSQL.noop,
        ),
    ]
