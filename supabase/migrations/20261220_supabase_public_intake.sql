BEGIN;

ALTER TABLE public.admin_users ADD COLUMN IF NOT EXISTS ui_preferences jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Preserve the existing business tables and all historical rows. The snapshot
-- keeps current form fields losslessly; normalized columns remain queryable.
ALTER TABLE public.career_applications
  ADD COLUMN IF NOT EXISTS intake_details jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS intake_files jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS document_delivery jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS job_description text,
  ALTER COLUMN pseudonym DROP NOT NULL,
  ALTER COLUMN pronouns DROP NOT NULL;
ALTER TABLE public.partner_applications
  ADD COLUMN IF NOT EXISTS intake_details jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS intake_files jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS document_delivery jsonb NOT NULL DEFAULT '{}'::jsonb,
  ALTER COLUMN representative_pseudonym DROP NOT NULL,
  ALTER COLUMN representative_pronouns DROP NOT NULL;
ALTER TABLE public.project_proposals
  ADD COLUMN IF NOT EXISTS intake_details jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS intake_files jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS document_delivery jsonb NOT NULL DEFAULT '{}'::jsonb;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('career-documents', 'career-documents', false, 4194304, ARRAY['application/pdf']),
  ('partner-documents', 'partner-documents', false, 4194304, ARRAY['application/pdf']),
  ('proposal-documents', 'proposal-documents', false, 4194304, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE SET public = false,
  file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

-- All public writes pass through validated, rate-limited server routes.
-- Restrictive policies also constrain any legacy permissive policies.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['career_applications', 'partner_applications', 'project_proposals'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS intake_server_insert ON public.%I', t);
    EXECUTE format('CREATE POLICY intake_server_insert ON public.%I AS RESTRICTIVE FOR INSERT TO anon, authenticated WITH CHECK (false)', t);
    EXECUTE format('DROP POLICY IF EXISTS intake_admin_read ON public.%I', t);
    EXECUTE format('CREATE POLICY intake_admin_read ON public.%I AS RESTRICTIVE FOR SELECT TO anon, authenticated USING (public.get_current_admin_role() IN (''superadmin'', ''admin'') AND (auth.jwt()->>''aal'') = ''aal2'')', t);
    EXECUTE format('DROP POLICY IF EXISTS intake_superadmin_delete ON public.%I', t);
    EXECUTE format('CREATE POLICY intake_superadmin_delete ON public.%I AS RESTRICTIVE FOR DELETE TO anon, authenticated USING (public.get_current_admin_role() = ''superadmin'' AND (auth.jwt()->>''aal'') = ''aal2'')', t);
    EXECUTE format('DROP POLICY IF EXISTS intake_admin_update ON public.%I', t);
    EXECUTE format('CREATE POLICY intake_admin_update ON public.%I AS RESTRICTIVE FOR UPDATE TO anon, authenticated USING (public.get_current_admin_role() IN (''superadmin'', ''admin'') AND (auth.jwt()->>''aal'') = ''aal2'') WITH CHECK (public.get_current_admin_role() IN (''superadmin'', ''admin'') AND (auth.jwt()->>''aal'') = ''aal2'')', t);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (created_at DESC)', 'idx_' || t || '_created_at', t);
  END LOOP;
END $$;

DROP POLICY IF EXISTS intake_private_files ON storage.objects;
CREATE POLICY intake_private_files ON storage.objects AS RESTRICTIVE
  FOR ALL TO anon, authenticated
  USING (bucket_id NOT IN ('career-documents', 'partner-documents', 'proposal-documents')
    OR (public.get_current_admin_role() IN ('superadmin', 'admin') AND (auth.jwt()->>'aal') = 'aal2'))
  WITH CHECK (bucket_id NOT IN ('career-documents', 'partner-documents', 'proposal-documents'));

NOTIFY pgrst, 'reload schema';
COMMIT;
