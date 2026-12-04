ALTER TABLE public.properties
    ADD COLUMN document_status TEXT
        CHECK (document_status IN ('complete_certified', 'partially_available'));
