-- R8: a station may read ONE participant's latest valid measured personal rhythm, only when the facilitator explicitly asks.
-- Scope: the activity token's facility and mode (token must be valid, unrevoked, from its own origin, on an authorized
-- session with handles enabled), an active handle of that same facility, Reaction Speed tap protocol 2 only (never older
-- protocols, never partial sessions — those record no personal BPM). STABLE: read-only by construction; nothing is stored.
-- Executable by service_role only (the institutional server); never by anon or authenticated users.
BEGIN;
CREATE FUNCTION public.ritnome_rep_token_personal_bpm(p_token_hash text,p_origin text,p_price text,p_handle uuid)
RETURNS TABLE(ok boolean,bpm numeric,recorded_at timestamptz) LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
DECLARE t public.ritnome_activity_token%ROWTYPE; c record;
BEGIN
 SELECT * INTO t FROM public.ritnome_activity_token x WHERE x.token_hash=p_token_hash;
 IF NOT FOUND OR t.revoked_at IS NOT NULL OR t.origin<>p_origin THEN RETURN QUERY SELECT false,NULL::numeric,NULL::timestamptz; RETURN; END IF;
 SELECT * INTO c FROM public.ritnome_rep_session_check(t.session_id,p_price,false);
 IF NOT c.ok OR NOT c.handles_enabled THEN RETURN QUERY SELECT false,NULL::numeric,NULL::timestamptz; RETURN; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.ritnome_participant_handle h WHERE h.handle_id=p_handle AND h.livemode=c.livemode AND h.facility_id=c.facility_id AND h.retired_at IS NULL) THEN
  RETURN QUERY SELECT true,NULL::numeric,NULL::timestamptz; RETURN; END IF;
 RETURN QUERY SELECT true,p.personal_bpm,p.recorded_at FROM public.ritnome_participant_progress p
  WHERE p.handle_id=p_handle AND p.activity_key='reaction-speed' AND p.setting='tap-v2' AND p.personal_bpm IS NOT NULL
  ORDER BY p.recorded_at DESC LIMIT 1;
 IF NOT FOUND THEN RETURN QUERY SELECT true,NULL::numeric,NULL::timestamptz; END IF;
END $$;
REVOKE ALL ON FUNCTION public.ritnome_rep_token_personal_bpm(text,text,text,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ritnome_rep_token_personal_bpm(text,text,text,uuid) TO service_role;
COMMIT;
