CREATE TABLE public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'client'
        CHECK (role IN ('client', 'commissioner', 'admin')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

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

    INSERT INTO public.profiles (id, role)
    VALUES (NEW.id, requested_role);
    RETURN NEW;
END;
$$;

CREATE TRIGGER auth_user_create_profile
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.create_profile_for_new_user();

INSERT INTO public.profiles (id, role)
SELECT
    id,
    CASE
        WHEN raw_user_meta_data ->> 'role' = 'commissioner' THEN 'commissioner'
        ELSE 'client'
    END
FROM auth.users
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.profiles TO authenticated;

CREATE OR REPLACE FUNCTION public.is_property_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = (SELECT auth.uid())
          AND role = 'admin'
    );
$$;

CREATE POLICY profiles_read_self_or_admin
    ON public.profiles
    FOR SELECT
    TO authenticated
    USING (id = (SELECT auth.uid()) OR public.is_property_admin());

ALTER TABLE public.properties
    ADD COLUMN owner_id UUID REFERENCES auth.users (id) ON DELETE SET NULL,
    ADD COLUMN moderation_status TEXT NOT NULL DEFAULT 'approved'
        CHECK (moderation_status IN ('pending', 'approved', 'rejected')),
    ADD COLUMN moderation_note VARCHAR(500);

UPDATE public.properties SET moderation_status = 'approved';

DROP POLICY IF EXISTS public_read_published_properties ON public.properties;

CREATE POLICY public_read_approved_properties
    ON public.properties
    FOR SELECT
    TO anon, authenticated
    USING (status = 'published' AND moderation_status = 'approved');

CREATE POLICY owners_read_own_properties
    ON public.properties
    FOR SELECT
    TO authenticated
    USING (owner_id = (SELECT auth.uid()));

CREATE POLICY admins_read_all_properties
    ON public.properties
    FOR SELECT
    TO authenticated
    USING (public.is_property_admin());

GRANT INSERT, UPDATE, DELETE ON public.properties TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.properties_id_seq TO authenticated;

CREATE POLICY owners_create_properties
    ON public.properties
    FOR INSERT
    TO authenticated
    WITH CHECK (
        owner_id = (SELECT auth.uid())
        AND is_demo = FALSE
        AND moderation_status = 'pending'
        AND status = 'published'
    );

CREATE POLICY owners_update_properties
    ON public.properties
    FOR UPDATE
    TO authenticated
    USING (owner_id = (SELECT auth.uid()) AND is_demo = FALSE)
    WITH CHECK (
        owner_id = (SELECT auth.uid())
        AND is_demo = FALSE
        AND moderation_status = 'pending'
    );

CREATE POLICY admins_update_properties
    ON public.properties
    FOR UPDATE
    TO authenticated
    USING (public.is_property_admin())
    WITH CHECK (public.is_property_admin());

CREATE POLICY owners_delete_properties
    ON public.properties
    FOR DELETE
    TO authenticated
    USING (owner_id = (SELECT auth.uid()) AND is_demo = FALSE);

CREATE POLICY admins_delete_properties
    ON public.properties
    FOR DELETE
    TO authenticated
    USING (public.is_property_admin());

CREATE TABLE public.property_media (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    property_id BIGINT NOT NULL REFERENCES public.properties (id) ON DELETE CASCADE,
    storage_path TEXT NOT NULL UNIQUE,
    media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video')),
    mime_type TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE public.property_media ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON public.property_media TO authenticated;
GRANT SELECT ON public.property_media TO anon;

CREATE POLICY read_visible_property_media
    ON public.property_media
    FOR SELECT
    TO anon, authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.properties AS p
            WHERE p.id = property_id
              AND (
                  (p.status = 'published' AND p.moderation_status = 'approved')
                  OR p.owner_id = (SELECT auth.uid())
                  OR public.is_property_admin()
              )
        )
    );

CREATE POLICY owners_add_property_media
    ON public.property_media
    FOR INSERT
    TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.properties AS p
            WHERE p.id = property_id
              AND p.owner_id = (SELECT auth.uid())
              AND p.moderation_status = 'pending'
              AND p.is_demo = FALSE
        )
    );

CREATE POLICY owners_remove_property_media
    ON public.property_media
    FOR DELETE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.properties AS p
            WHERE p.id = property_id
              AND p.owner_id = (SELECT auth.uid())
              AND p.is_demo = FALSE
        )
    );

CREATE POLICY admins_manage_property_media
    ON public.property_media
    FOR ALL
    TO authenticated
    USING (public.is_property_admin())
    WITH CHECK (public.is_property_admin());

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'property-media',
    'property-media',
    FALSE,
    104857600,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif',
          'video/mp4', 'video/webm', 'video/quicktime']
)
ON CONFLICT (id) DO UPDATE
SET public = FALSE,
    file_size_limit = 104857600,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE OR REPLACE FUNCTION public.can_read_property_media_object(object_path TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT public.is_property_admin()
        OR EXISTS (
            SELECT 1
            FROM public.property_media AS pm
            JOIN public.properties AS p ON p.id = pm.property_id
            WHERE pm.storage_path = object_path
              AND (
                  (p.status = 'published' AND p.moderation_status = 'approved')
                  OR p.owner_id = (SELECT auth.uid())
              )
        );
$$;

CREATE POLICY property_media_upload_own_folder
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'property-media'
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT
    );

CREATE POLICY property_media_read_approved_or_owner
    ON storage.objects
    FOR SELECT
    TO anon, authenticated
    USING (
        bucket_id = 'property-media'
        AND public.can_read_property_media_object(name)
    );

CREATE POLICY property_media_delete_own_folder
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'property-media'
        AND (
            (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT
            OR public.is_property_admin()
        )
    );

CREATE INDEX property_media_property_id_idx
    ON public.property_media (property_id);

CREATE INDEX properties_moderation_status_idx
    ON public.properties (moderation_status, status);
