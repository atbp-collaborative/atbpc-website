-- Apply after 20261214_supabase_scheduler.sql, before deploying the new UI.
BEGIN;
ALTER TABLE public.scheduler_requests ADD COLUMN IF NOT EXISTS duration_minutes integer;
ALTER TABLE public.scheduler_requests ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'public';
ALTER TABLE public.scheduler_requests ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES public.admin_users(id);
UPDATE public.scheduler_requests SET duration_minutes = CASE WHEN meeting_type = 'online' THEN 30 ELSE 60 END
WHERE booking_mode = 'timed' AND duration_minutes IS NULL;
ALTER TABLE public.scheduler_requests DROP CONSTRAINT IF EXISTS scheduler_request_selection;
ALTER TABLE public.scheduler_requests ADD CONSTRAINT scheduler_request_selection CHECK (
  source IN ('public', 'admin') AND (
    (booking_mode = 'timed' AND end_date IS NULL AND start_time IS NOT NULL AND
      (duration_minutes IS NULL OR duration_minutes BETWEEN 1 AND 1439) AND
      (source = 'public' AND start_time IN ('10:00'::time, '14:00'::time, '19:00'::time) OR
       source = 'admin' AND duration_minutes IS NOT NULL AND
       extract(epoch FROM start_time) / 60 + duration_minutes < 1440)) OR
    (booking_mode = 'quick_all_day' AND end_date IS NULL AND start_time IS NULL AND meeting_type = 'meet-up') OR
    (booking_mode = 'multiple_days' AND end_date IS NOT NULL AND end_date >= booking_date AND start_time IS NULL AND meeting_type = 'meet-up')
  )
);

-- Symmetric half-open intervals plus the existing fixed-slot buffer policy.
-- Public starts represent up to 60 minutes across the two session types.
CREATE OR REPLACE FUNCTION public.scheduler_intervals_conflict(
  p_date date, p_time time, p_duration integer, p_other_date date, p_other_time time, p_other_duration integer
) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public, pg_temp AS $$
  SELECT ((p_date + p_time) < (p_other_date + p_other_time) + make_interval(mins => p_other_duration)
    AND (p_other_date + p_other_time) < (p_date + p_time) + make_interval(mins => p_duration)) OR EXISTS (
    SELECT 1 FROM unnest(ARRAY['10:00'::time, '14:00'::time, '19:00'::time]) a(slot)
      CROSS JOIN unnest(ARRAY['10:00'::time, '14:00'::time, '19:00'::time]) b(slot)
    WHERE (p_date + a.slot) < (p_date + p_time) + make_interval(mins => p_duration)
      AND (p_date + p_time) < (p_date + a.slot) + interval '60 minutes'
      AND (p_other_date + b.slot) < (p_other_date + p_other_time) + make_interval(mins => p_other_duration)
      AND (p_other_date + p_other_time) < (p_other_date + b.slot) + interval '60 minutes'
      AND public.scheduler_slots_conflict(p_date, a.slot, p_other_date, b.slot)
  );
$$;

CREATE OR REPLACE FUNCTION public.scheduler_interval_taken(
  p_date date, p_time time, p_duration integer, p_exclude uuid DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql VOLATILE SET search_path = public, pg_temp AS $$
DECLARE r public.scheduler_requests%ROWTYPE; d date;
BEGIN
  IF EXISTS (SELECT 1 FROM public.scheduler_blocks b WHERE b.removed_at IS NULL AND
    public.scheduler_intervals_conflict(p_date, p_time, p_duration, b.block_date, b.start_time, 30)) THEN RETURN true; END IF;
  FOR r IN SELECT * FROM public.scheduler_requests WHERE status IN ('pending', 'approved') AND (p_exclude IS NULL OR id <> p_exclude) LOOP
    IF r.booking_mode = 'timed' THEN
      IF public.scheduler_intervals_conflict(p_date, p_time, p_duration, r.booking_date, r.start_time,
        coalesce(r.duration_minutes, CASE WHEN r.meeting_type = 'online' THEN 30 ELSE 60 END)) THEN RETURN true; END IF;
    ELSE
      FOR d IN SELECT generate_series(r.booking_date, coalesce(r.end_date, r.booking_date), interval '1 day')::date LOOP
        IF public.scheduler_intervals_conflict(p_date, p_time, p_duration, d, '00:00', 1440) THEN RETURN true; END IF;
      END LOOP;
      IF r.booking_mode = 'multiple_days' AND public.scheduler_trailing_contains(r.end_date, p_date) THEN RETURN true; END IF;
    END IF;
  END LOOP;
  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.scheduler_slot_taken(p_date date, p_time time)
RETURNS boolean LANGUAGE sql VOLATILE SET search_path = public, pg_temp AS $$
  SELECT public.scheduler_interval_taken(p_date, p_time, 60);
$$;

CREATE OR REPLACE FUNCTION public.scheduler_available(
  p_meeting_type text, p_mode text, p_date date, p_end_date date DEFAULT NULL, p_time time DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql VOLATILE SET search_path = public, pg_temp AS $$
DECLARE d date; n integer := 0; v_trailing integer;
BEGIN
  IF public.scheduler_date_allowed(p_date, p_meeting_type, p_mode) IS NOT TRUE THEN RETURN false; END IF;
  IF p_mode = 'timed' THEN
    RETURN p_end_date IS NULL AND p_time IN ('10:00'::time, '14:00'::time, '19:00'::time)
      AND NOT public.scheduler_slot_taken(p_date, p_time);
  END IF;
  IF p_mode = 'quick_all_day' THEN
    RETURN p_end_date IS NULL AND p_time IS NULL AND NOT public.scheduler_interval_taken(p_date, '00:00', 1440);
  END IF;
  IF p_mode <> 'multiple_days' OR p_end_date IS NULL OR p_end_date < p_date OR p_time IS NOT NULL OR
    public.scheduler_date_allowed(p_end_date, p_meeting_type, p_mode) IS NOT TRUE OR p_end_date - p_date >= 200 THEN RETURN false; END IF;
  FOR d IN SELECT generate_series(p_date, p_end_date, interval '1 day')::date LOOP
    IF public.scheduler_interval_taken(d, '00:00', 1440) THEN RETURN false; END IF;
  END LOOP;
  SELECT multiple_days_trailing_workdays INTO v_trailing FROM public.scheduler_settings WHERE id = 1;
  d := p_end_date;
  WHILE n < v_trailing LOOP
    d := d + 1;
    IF extract(dow FROM d)::integer BETWEEN 1 AND 5 THEN
      n := n + 1;
      IF public.scheduler_interval_taken(d, '00:00', 1440) THEN RETURN false; END IF;
    END IF;
  END LOOP;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.scheduler_admin_create_session(
  p_name text, p_email text, p_project text, p_meeting_type text,
  p_date date, p_time time, p_duration integer, p_notes text DEFAULT ''
) RETURNS public.scheduler_requests LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE r public.scheduler_requests%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR public.get_current_admin_role() IS NULL OR
    public.get_current_admin_role() NOT IN ('superadmin', 'admin') OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' THEN
    RAISE EXCEPTION 'Scheduler admin access required' USING ERRCODE = '42501';
  END IF;
  IF p_date IS NULL OR p_time IS NULL OR p_duration IS NULL OR p_duration NOT BETWEEN 1 AND 1439 OR
    extract(epoch FROM p_time)::integer % 60 <> 0 OR extract(epoch FROM p_time) / 60 + p_duration >= 1440 OR
    (p_date + p_time) AT TIME ZONE 'Asia/Manila' <= now() OR
    p_meeting_type IS NULL OR p_meeting_type NOT IN ('online', 'meet-up') OR
    p_name IS NULL OR length(trim(p_name)) NOT BETWEEN 1 AND 200 OR
    p_email IS NULL OR length(p_email) > 254 OR p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR
    p_project IS NULL OR length(trim(p_project)) NOT BETWEEN 1 AND 300 OR length(coalesce(p_notes, '')) > 4000 THEN
    RAISE EXCEPTION 'Invalid session details or start/end time' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(1648, 3122);
  IF public.scheduler_interval_taken(p_date, p_time, p_duration) THEN
    RAISE EXCEPTION 'Schedule no longer available' USING ERRCODE = '23P01';
  END IF;
  INSERT INTO public.scheduler_requests(status, meeting_type, booking_mode, booking_date, start_time,
    duration_minutes, name, email, project, details, source, created_by, decided_by, decided_at)
  VALUES ('approved', p_meeting_type, 'timed', p_date, p_time, p_duration, trim(p_name), p_email, trim(p_project),
    jsonb_build_object('notes', coalesce(p_notes, '')), 'admin', auth.uid(), auth.uid(), now()) RETURNING * INTO r;
  INSERT INTO public.scheduler_audit(actor_id, action, request_id, after_state)
    VALUES (auth.uid(), 'admin_session_created', r.id, jsonb_build_object('date', p_date, 'time', p_time, 'duration', p_duration, 'status', r.status));
  RETURN r;
END;
$$;

CREATE OR REPLACE FUNCTION public.scheduler_admin_decide(p_id uuid, p_status text, p_expected_version integer, p_reason text DEFAULT NULL)
RETURNS public.scheduler_requests LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE r public.scheduler_requests%ROWTYPE; previous text;
BEGIN
  IF auth.uid() IS NULL OR public.get_current_admin_role() IS NULL OR public.get_current_admin_role() NOT IN ('superadmin', 'admin') OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' THEN
    RAISE EXCEPTION 'Scheduler admin access required' USING ERRCODE = '42501';
  END IF;
  IF p_status IS NULL OR p_status NOT IN ('approved', 'rejected', 'cancelled') THEN RAISE EXCEPTION 'Invalid status' USING ERRCODE = '22023'; END IF;
  PERFORM pg_advisory_xact_lock(1648, 3122);
  SELECT * INTO r FROM public.scheduler_requests WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Request not found' USING ERRCODE = 'P0002'; END IF;
  IF p_expected_version IS NULL OR r.version <> p_expected_version THEN RAISE EXCEPTION 'Request was changed' USING ERRCODE = '40001'; END IF;
  previous := r.status;
  IF p_status = 'approved' AND r.status NOT IN ('pending', 'approved') THEN
    IF r.source = 'admin' THEN
      IF public.scheduler_interval_taken(r.booking_date, r.start_time, r.duration_minutes, r.id) THEN
        RAISE EXCEPTION 'Schedule no longer available' USING ERRCODE = '23P01';
      END IF;
    ELSIF public.scheduler_available(r.meeting_type, r.booking_mode, r.booking_date, r.end_date, r.start_time) IS NOT TRUE THEN
      RAISE EXCEPTION 'Schedule no longer available' USING ERRCODE = '23P01';
    END IF;
  END IF;
  UPDATE public.scheduler_requests SET status = p_status, version = version + 1, decided_by = auth.uid(),
    decided_at = now(), decision_reason = p_reason, updated_at = now() WHERE id = p_id RETURNING * INTO r;
  INSERT INTO public.scheduler_audit(actor_id, action, request_id, before_state, after_state)
    VALUES (auth.uid(), 'request_decided', p_id, jsonb_build_object('status', previous, 'version', p_expected_version),
      jsonb_build_object('status', p_status, 'version', r.version));
  RETURN r;
END;
$$;

REVOKE ALL ON FUNCTION public.scheduler_intervals_conflict(date, time, integer, date, time, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.scheduler_interval_taken(date, time, integer, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.scheduler_admin_create_session(text, text, text, text, date, time, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.scheduler_admin_create_session(text, text, text, text, date, time, integer, text) TO authenticated;
COMMIT;
