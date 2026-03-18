from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ("textProcessing", "0002_fix_session_summaries_user_id_uuid"),
    ]

    operations = [
        migrations.RunSQL(
            sql="""
            DO $$
            DECLARE
                sessions_count BIGINT;
                messages_count BIGINT;
                summaries_count BIGINT;
            BEGIN
                SELECT COUNT(*) INTO sessions_count FROM public.sessions;
                SELECT COUNT(*) INTO messages_count FROM public.messages;
                SELECT COUNT(*) INTO summaries_count FROM public.session_summaries;

                IF sessions_count > 0 OR messages_count > 0 OR summaries_count > 0 THEN
                    RAISE EXCEPTION 'Cannot auto-convert user_id columns: sessions/messages/session_summaries contain data. Please migrate existing rows manually first.';
                END IF;

                ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_user_id_fkey;
                ALTER TABLE public.sessions DROP CONSTRAINT IF EXISTS sessions_user_id_fkey;
                ALTER TABLE public.session_summaries DROP CONSTRAINT IF EXISTS session_summaries_user_id_fkey;

                IF EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_schema = 'public' AND table_name = 'sessions' AND column_name = 'user_id' AND data_type <> 'integer'
                ) THEN
                    ALTER TABLE public.sessions DROP COLUMN user_id;
                    ALTER TABLE public.sessions ADD COLUMN user_id INTEGER NOT NULL;
                END IF;

                IF EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_schema = 'public' AND table_name = 'messages' AND column_name = 'user_id' AND data_type <> 'integer'
                ) THEN
                    ALTER TABLE public.messages DROP COLUMN user_id;
                    ALTER TABLE public.messages ADD COLUMN user_id INTEGER NOT NULL;
                END IF;

                IF EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_schema = 'public' AND table_name = 'session_summaries' AND column_name = 'user_id' AND data_type <> 'integer'
                ) THEN
                    ALTER TABLE public.session_summaries DROP COLUMN user_id;
                    ALTER TABLE public.session_summaries ADD COLUMN user_id INTEGER NOT NULL;
                END IF;

                ALTER TABLE public.sessions
                    ADD CONSTRAINT sessions_user_id_fkey
                    FOREIGN KEY (user_id) REFERENCES public.auth_user(id) ON DELETE CASCADE;

                ALTER TABLE public.messages
                    ADD CONSTRAINT messages_user_id_fkey
                    FOREIGN KEY (user_id) REFERENCES public.auth_user(id) ON DELETE CASCADE;

                ALTER TABLE public.session_summaries
                    ADD CONSTRAINT session_summaries_user_id_fkey
                    FOREIGN KEY (user_id) REFERENCES public.auth_user(id) ON DELETE CASCADE;
            END $$;
            """,
            reverse_sql=migrations.RunSQL.noop,
        ),
    ]
