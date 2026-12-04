ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS last_name TEXT,
    ADD COLUMN IF NOT EXISTS post_name TEXT,
    ADD COLUMN IF NOT EXISTS phone TEXT,
    ADD COLUMN IF NOT EXISTS address TEXT,
    ADD COLUMN IF NOT EXISTS avatar_path TEXT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'profiles_avatar_path_owner'
          AND conrelid = 'public.profiles'::REGCLASS
    ) THEN
        ALTER TABLE public.profiles
            ADD CONSTRAINT profiles_avatar_path_owner
            CHECK (avatar_path IS NULL OR split_part(avatar_path, '/', 1) = id::TEXT);
    END IF;
END;
$$;

UPDATE public.profiles AS p
SET
    last_name = NULLIF(BTRIM(u.raw_user_meta_data ->> 'last_name'), ''),
    post_name = NULLIF(BTRIM(u.raw_user_meta_data ->> 'post_name'), ''),
    phone = NULLIF(BTRIM(u.raw_user_meta_data ->> 'phone'), ''),
    address = NULLIF(BTRIM(u.raw_user_meta_data ->> 'address'), '')
FROM auth.users AS u
WHERE u.id = p.id;

CREATE OR REPLACE FUNCTION public.create_profile_for_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    requested_role TEXT;
BEGIN
    requested_role := NEW.raw_user_meta_data ->> 'role';
    IF requested_role IS NULL OR requested_role NOT IN ('client', 'commissioner') THEN
        requested_role := 'client';
    END IF;

    INSERT INTO public.profiles (id, role, last_name, post_name, phone, address)
    VALUES (
        NEW.id,
        requested_role,
        NULLIF(BTRIM(NEW.raw_user_meta_data ->> 'last_name'), ''),
        NULLIF(BTRIM(NEW.raw_user_meta_data ->> 'post_name'), ''),
        NULLIF(BTRIM(NEW.raw_user_meta_data ->> 'phone'), ''),
        NULLIF(BTRIM(NEW.raw_user_meta_data ->> 'address'), '')
    );
    RETURN NEW;
END;
$$;

GRANT UPDATE (last_name, post_name, phone, address, avatar_path)
    ON public.profiles TO authenticated;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'profiles'
          AND policyname = 'profiles_update_self'
    ) THEN
        CREATE POLICY profiles_update_self
            ON public.profiles
            FOR UPDATE
            TO authenticated
            USING (id = (SELECT auth.uid()))
            WITH CHECK (id = (SELECT auth.uid()));
    END IF;
END;
$$;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'profile-photos',
    'profile-photos',
    TRUE,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = TRUE,
    file_size_limit = 5242880,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'storage'
          AND tablename = 'objects'
          AND policyname = 'profile_photos_public_read'
    ) THEN
        CREATE POLICY profile_photos_public_read
            ON storage.objects
            FOR SELECT
            TO anon, authenticated
            USING (bucket_id = 'profile-photos');
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'storage'
          AND tablename = 'objects'
          AND policyname = 'profile_photos_upload_own_folder'
    ) THEN
        CREATE POLICY profile_photos_upload_own_folder
            ON storage.objects
            FOR INSERT
            TO authenticated
            WITH CHECK (
                bucket_id = 'profile-photos'
                AND (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'storage'
          AND tablename = 'objects'
          AND policyname = 'profile_photos_delete_own_folder'
    ) THEN
        CREATE POLICY profile_photos_delete_own_folder
            ON storage.objects
            FOR DELETE
            TO authenticated
            USING (
                bucket_id = 'profile-photos'
                AND (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT
            );
    END IF;
END;
$$;
