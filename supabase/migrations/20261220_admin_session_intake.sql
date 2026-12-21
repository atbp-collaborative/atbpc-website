-- Apply after 20261219_admin_calendar_sessions.sql.
BEGIN;

CREATE OR REPLACE FUNCTION public.scheduler_admin_selection_available(
  p_mode text, p_date date, p_end_date date, p_time time, p_duration integer, p_exclude uuid DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql VOLATILE SET search_path = public, pg_temp AS $$
DECLARE d date; n integer := 0; v_trailing integer;
BEGIN
  IF p_date IS NULL THEN RETURN false; END IF;
  IF p_mode = 'timed' THEN
    RETURN p_time IS NOT NULL AND p_duration BETWEEN 1 AND 1439 AND p_end_date IS NULL
      AND NOT public.scheduler_interval_taken(p_date, p_time, p_duration, p_exclude);
  END IF;
  IF p_mode = 'quick_all_day' THEN
    RETURN p_end_date IS NULL AND p_time IS NULL AND NOT public.scheduler_interval_taken(p_date, '00:00', 1440, p_exclude);
  END IF;
  IF p_mode <> 'multiple_days' OR p_end_date IS NULL OR p_end_date < p_date OR p_end_date - p_date >= 200 OR p_time IS NOT NULL THEN RETURN false; END IF;
  FOR d IN SELECT generate_series(p_date, p_end_date, interval '1 day')::date LOOP
    IF public.scheduler_interval_taken(d, '00:00', 1440, p_exclude) THEN RETURN false; END IF;
  END LOOP;
  SELECT multiple_days_trailing_workdays INTO v_trailing FROM public.scheduler_settings WHERE id = 1;
  d := p_end_date;
  WHILE n < v_trailing LOOP
    d := d + 1;
    IF extract(dow FROM d)::integer BETWEEN 1 AND 5 THEN
      n := n + 1;
      IF public.scheduler_interval_taken(d, '00:00', 1440, p_exclude) THEN RETURN false; END IF;
    END IF;
  END LOOP;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.scheduler_admin_create_intake(p_details jsonb)
RETURNS public.scheduler_requests LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  r public.scheduler_requests%ROWTYPE;
  v_mode text; v_date date; v_end_date date; v_time time; v_duration integer; v_name text; a jsonb; k text;
BEGIN
  IF auth.uid() IS NULL OR public.get_current_admin_role() IS NULL OR public.get_current_admin_role() NOT IN ('superadmin', 'admin') OR auth.jwt()->>'aal' IS DISTINCT FROM 'aal2' THEN
    RAISE EXCEPTION 'Scheduler admin access required' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(p_details) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Intake details are required' USING ERRCODE = '22023'; END IF;
  FOREACH k IN ARRAY ARRAY['firstName', 'lastName', 'email', 'contactNumber', 'projectCategory', 'projectTypology', 'projectType', 'date', 'meetingType', 'bookingMode'] LOOP
    IF jsonb_typeof(p_details->k) IS DISTINCT FROM 'string' OR length(trim(p_details->>k)) = 0 THEN
      RAISE EXCEPTION 'Required intake field is missing: %', k USING ERRCODE = '22023';
    END IF;
  END LOOP;
  FOREACH k IN ARRAY ARRAY['clientAddress', 'address'] LOOP
    a := p_details->k;
    IF jsonb_typeof(a) IS DISTINCT FROM 'object' OR length(trim(coalesce(a->>'country', ''))) = 0 OR
      (length(trim(coalesce(a->>'cityCode', ''))) = 0 AND length(trim(coalesce(a->>'cityName', ''))) < 3) OR
      (a->>'country' = 'Philippines' AND
        (length(trim(coalesce(nullif(a->>'regionCode', ''), a->>'regionName', ''))) = 0 OR
         length(trim(coalesce(nullif(a->>'provinceCode', ''), a->>'provinceName', ''))) = 0)) THEN
      RAISE EXCEPTION 'Client and project addresses are required' USING ERRCODE = '22023';
    END IF;
  END LOOP;
  IF p_details->>'meetingType' NOT IN ('online', 'meet-up') OR p_details->>'bookingMode' NOT IN ('timed', 'all-day') OR
    (p_details->>'meetingType' = 'meet-up' AND (length(trim(coalesce(p_details->>'venue', ''))) < 3 OR coalesce(p_details->>'location', '') !~* '^https?://[^[:space:]]+')) OR
    length(coalesce(p_details->>'notes', '')) > 4000 OR
    length(p_details->>'email') > 254 OR p_details->>'email' !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN
    RAISE EXCEPTION 'Invalid meeting, venue, or contact details' USING ERRCODE = '22023';
  END IF;
  v_date := (p_details->>'date')::date;
  v_name := trim(concat_ws(' ', trim(p_details->>'firstName'), nullif(trim(p_details->>'middleName'), ''), trim(p_details->>'lastName')));
  IF length(v_name) > 200 OR length(p_details->>'projectType') > 300 OR v_date < (now() AT TIME ZONE 'Asia/Manila')::date THEN
    RAISE EXCEPTION 'Invalid client, project, or session date' USING ERRCODE = '22023';
  END IF;
  v_mode := CASE WHEN p_details->>'bookingMode' = 'all-day' THEN 'multiple_days' WHEN p_details->>'startTime' = 'all-day' THEN 'quick_all_day' ELSE 'timed' END;
  IF v_mode <> 'timed' AND (p_details->>'meetingType' <> 'meet-up' OR coalesce(p_details->>'endTime', '') <> '' OR
    (v_mode = 'multiple_days' AND coalesce(p_details->>'startTime', '') <> '')) THEN
    RAISE EXCEPTION 'Invalid all-day selection' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_advisory_xact_lock(1648, 3122);
  IF v_mode = 'timed' THEN
    IF coalesce(p_details->>'startTime', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR
       coalesce(p_details->>'endTime', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR coalesce(p_details->>'endDate', '') <> '' THEN
      RAISE EXCEPTION 'Invalid timed selection' USING ERRCODE = '22023';
    END IF;
    v_time := (p_details->>'startTime')::time;
    v_duration := extract(epoch FROM ((p_details->>'endTime')::time - v_time))::integer / 60;
    -- Reuse atomic time validation/creation, then save the entire public-shaped intake.
    SELECT * INTO r FROM public.scheduler_admin_create_session(v_name, p_details->>'email', p_details->>'projectType',
      p_details->>'meetingType', v_date, v_time, v_duration, coalesce(p_details->>'notes', ''));
    UPDATE public.scheduler_requests SET details = p_details WHERE id = r.id RETURNING * INTO r;
  ELSE
    v_end_date := nullif(p_details->>'endDate', '')::date;
    IF public.scheduler_admin_selection_available(v_mode, v_date, v_end_date, NULL, NULL) IS NOT TRUE THEN
      RAISE EXCEPTION 'Schedule no longer available' USING ERRCODE = '23P01';
    END IF;
    INSERT INTO public.scheduler_requests(status, meeting_type, booking_mode, booking_date, end_date, name, email, project, details, source, created_by, decided_by, decided_at)
      VALUES ('approved', p_details->>'meetingType', v_mode, v_date, v_end_date, v_name, p_details->>'email', p_details->>'projectType', p_details, 'admin', auth.uid(), auth.uid(), now()) RETURNING * INTO r;
    INSERT INTO public.scheduler_audit(actor_id, action, request_id, after_state)
      VALUES (auth.uid(), 'admin_session_created', r.id, jsonb_build_object('date', v_date, 'end_date', v_end_date, 'mode', v_mode, 'status', r.status));
  END IF;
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
      IF public.scheduler_admin_selection_available(r.booking_mode, r.booking_date, r.end_date, r.start_time, r.duration_minutes, r.id) IS NOT TRUE THEN
        RAISE EXCEPTION 'Schedule no longer available' USING ERRCODE = '23P01';
      END IF;
    ELSIF public.scheduler_available(r.meeting_type, r.booking_mode, r.booking_date, r.end_date, r.start_time) IS NOT TRUE THEN
      RAISE EXCEPTION 'Schedule no longer available' USING ERRCODE = '23P01';
    END IF;
  END IF;
  UPDATE public.scheduler_requests SET status = p_status, version = version + 1, decided_by = auth.uid(),
    decided_at = now(), decision_reason = p_reason, updated_at = now() WHERE id = p_id RETURNING * INTO r;
  INSERT INTO public.scheduler_audit(actor_id, action, request_id, before_state, after_state)
    VALUES (auth.uid(), 'request_decided', p_id, jsonb_build_object('status', previous, 'version', p_expected_version), jsonb_build_object('status', p_status, 'version', r.version));
  RETURN r;
END;
$$;

REVOKE ALL ON FUNCTION public.scheduler_admin_selection_available(text, date, date, time, integer, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.scheduler_admin_create_intake(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.scheduler_admin_create_intake(jsonb) TO authenticated;
-- Browser clients must use the complete-intake RPC; keep the old helper internal.
REVOKE ALL ON FUNCTION public.scheduler_admin_create_session(text, text, text, text, date, time, integer, text) FROM authenticated;
COMMIT;
