ALTER TABLE public.properties
    ADD COLUMN neighborhood_id BIGINT REFERENCES public.neighborhoods (id) ON DELETE RESTRICT,
    ADD COLUMN avenue_id BIGINT,
    ADD CONSTRAINT properties_avenue_neighborhood_fkey
        FOREIGN KEY (avenue_id, neighborhood_id)
        REFERENCES public.avenues (id, neighborhood_id)
        ON DELETE RESTRICT,
    ADD CONSTRAINT properties_avenue_requires_neighborhood
        CHECK (avenue_id IS NULL OR neighborhood_id IS NOT NULL);

UPDATE public.properties AS p
SET neighborhood_id = n.id
FROM public.neighborhoods AS n
WHERE lower(btrim(p.neighborhood)) = lower(n.name)
   OR (n.name = 'Keshero' AND lower(btrim(p.neighborhood)) = 'kyeshero');

UPDATE public.properties AS p
SET avenue_id = a.id
FROM public.avenues AS a
WHERE p.neighborhood_id = a.neighborhood_id
  AND lower(btrim(p.address)) = lower(a.name);

CREATE INDEX properties_neighborhood_id_idx
    ON public.properties (neighborhood_id);
CREATE INDEX properties_avenue_id_idx
    ON public.properties (avenue_id);

ALTER TABLE public.communes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.neighborhoods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.avenues ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.communes, public.neighborhoods, public.avenues TO anon, authenticated;

CREATE POLICY public_read_goma_communes
    ON public.communes
    FOR SELECT
    TO anon, authenticated
    USING (TRUE);

CREATE POLICY public_read_goma_neighborhoods
    ON public.neighborhoods
    FOR SELECT
    TO anon, authenticated
    USING (TRUE);

CREATE POLICY public_read_goma_avenues
    ON public.avenues
    FOR SELECT
    TO anon, authenticated
    USING (TRUE);
