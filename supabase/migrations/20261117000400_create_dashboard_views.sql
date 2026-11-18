CREATE VIEW public.dashboard_summary
WITH (security_invoker = true)
AS
SELECT
    COUNT(*) AS total_listings,
    COUNT(*) FILTER (WHERE transaction_type = 'sale') AS sale_listings,
    COUNT(*) FILTER (WHERE transaction_type = 'rent') AS rent_listings,
    COUNT(*) FILTER (WHERE category = 'land') AS land_listings
FROM public.properties
WHERE status = 'published';

CREATE VIEW public.active_listings_by_neighborhood
WITH (security_invoker = true)
AS
SELECT neighborhood, COUNT(*) AS listing_count
FROM public.properties
WHERE status = 'published'
GROUP BY neighborhood;
