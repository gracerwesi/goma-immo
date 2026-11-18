ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.valuation_estimates ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.properties TO anon, authenticated;
GRANT SELECT ON public.dashboard_summary TO anon, authenticated;
GRANT SELECT ON public.active_listings_by_neighborhood TO anon, authenticated;

CREATE POLICY public_read_published_properties
    ON public.properties
    FOR SELECT
    TO anon, authenticated
    USING (status = 'published');
