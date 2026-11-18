CREATE INDEX properties_public_filters_idx
    ON public.properties (status, transaction_type, category, neighborhood);
CREATE INDEX properties_coordinates_idx
    ON public.properties (latitude, longitude);
CREATE INDEX properties_created_at_idx
    ON public.properties (created_at DESC);

CREATE INDEX inquiries_property_created_idx
    ON public.inquiries (property_id, created_at DESC);
CREATE INDEX inquiries_status_created_idx
    ON public.inquiries (status, created_at DESC);

CREATE INDEX valuation_estimates_created_at_idx
    ON public.valuation_estimates (created_at DESC);
