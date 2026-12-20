BEGIN;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['project_proposals', 'career_applications', 'partner_applications'] LOOP
    EXECUTE format('ALTER TABLE public.%I
      ADD COLUMN IF NOT EXISTS files_downloaded_at timestamptz,
      ADD COLUMN IF NOT EXISTS files_download_history jsonb NOT NULL DEFAULT ''[]''::jsonb,
      ADD COLUMN IF NOT EXISTS files_purge_started_at timestamptz,
      ADD COLUMN IF NOT EXISTS files_purged_at timestamptz,
      ADD COLUMN IF NOT EXISTS files_purged_by uuid', t);
  END LOOP;
END $$;

-- Atomically append each successful ZIP preparation and reject concurrent purges.
-- Called only by the authenticated server route after all bytes are available.
CREATE OR REPLACE FUNCTION public.log_intake_zip_download(target_table text, submission_id uuid, admin_id uuid)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE logged_at timestamptz := clock_timestamp(); result timestamptz;
BEGIN
  IF target_table NOT IN ('project_proposals', 'career_applications', 'partner_applications') THEN
    RAISE EXCEPTION 'Invalid intake table';
  END IF;
  EXECUTE format('UPDATE public.%I SET files_downloaded_at = $1,
    files_download_history = files_download_history || jsonb_build_array(jsonb_build_object(''at'', $1, ''by'', $2))
    WHERE id = $3 AND files_purge_started_at IS NULL AND files_purged_at IS NULL
    RETURNING files_downloaded_at', target_table)
    INTO result USING logged_at, admin_id, submission_id;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.log_intake_zip_download(text, uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.log_intake_zip_download(text, uuid, uuid) TO service_role;

NOTIFY pgrst, 'reload schema';
COMMIT;
