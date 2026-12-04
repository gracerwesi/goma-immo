CREATE OR REPLACE FUNCTION public.set_profile_role(
    p_target_user_id UUID,
    p_new_role TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    current_role TEXT;
    admin_count BIGINT;
BEGIN
    IF (SELECT auth.uid()) IS NULL THEN
        RAISE EXCEPTION 'Authentication is required to change profile roles.'
            USING ERRCODE = '42501';
    END IF;

    IF NOT public.is_property_admin() THEN
        RAISE EXCEPTION 'Only administrators can change profile roles.'
            USING ERRCODE = '42501';
    END IF;

    IF p_new_role IS NULL OR p_new_role NOT IN ('client', 'commissioner', 'admin') THEN
        RAISE EXCEPTION 'The requested profile role is not supported.'
            USING ERRCODE = '22023';
    END IF;

    IF p_target_user_id = (SELECT auth.uid()) THEN
        RAISE EXCEPTION 'Administrators cannot change their own role.'
            USING ERRCODE = '42501';
    END IF;

    PERFORM pg_advisory_xact_lock(73104, 11001);

    IF NOT public.is_property_admin() THEN
        RAISE EXCEPTION 'Only administrators can change profile roles.'
            USING ERRCODE = '42501';
    END IF;

    SELECT role
    INTO current_role
    FROM public.profiles
    WHERE id = p_target_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'The requested profile does not exist.'
            USING ERRCODE = 'P0002';
    END IF;

    IF current_role = 'admin' AND p_new_role <> 'admin' THEN
        SELECT COUNT(*)
        INTO admin_count
        FROM public.profiles
        WHERE role = 'admin';

        IF admin_count <= 1 THEN
            RAISE EXCEPTION 'The last administrator cannot be demoted.'
                USING ERRCODE = '23514';
        END IF;
    END IF;

    UPDATE public.profiles
    SET role = p_new_role
    WHERE id = p_target_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.set_profile_role(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_profile_role(UUID, TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.set_profile_role(UUID, TEXT) TO authenticated;
