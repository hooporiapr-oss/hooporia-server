-- R7: measurement protocols stay separate in Individual Progress.
-- Additive only: each personal BPM point now carries its activity and setting (protocol), and each activity+setting row
-- carries latest_bpm = the most recent VALID personal BPM (a partial session, which records no BPM, can never replace it).
-- Existing keys and their meaning are unchanged, so earlier sessions and clients keep working.
BEGIN;
CREATE OR REPLACE FUNCTION public.ritnome_rep_individual(p_session uuid,p_price text,p_handle uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE c record; out jsonb;
BEGIN
 SELECT * INTO c FROM public.ritnome_rep_session_check(p_session,p_price,true);
 IF NOT c.ok OR NOT c.handles_enabled THEN RETURN jsonb_build_object('ok',false,'reason',CASE WHEN c.ok THEN 'handles_off' ELSE c.reason END); END IF;
 IF NOT EXISTS(SELECT 1 FROM public.ritnome_participant_handle h WHERE h.handle_id=p_handle AND h.livemode=c.livemode AND h.facility_id=c.facility_id) THEN RETURN jsonb_build_object('ok',false,'reason','no_handle'); END IF;
 SELECT jsonb_build_object('ok',true,'handle_id',p_handle,
  'participation',(SELECT jsonb_build_object('runs',count(DISTINCT p.run_id),'minutes',coalesce(round(sum(p.minutes)::numeric,1),0),'activities',count(DISTINCT p.activity_key),'first',min(p.recorded_at),'last',max(p.recorded_at)) FROM public.ritnome_participant_progress p WHERE p.handle_id=p_handle),
  'personal_bpm',(SELECT coalesce(jsonb_agg(jsonb_build_object('at',p.recorded_at,'bpm',p.personal_bpm,'activity',p.activity_key,'setting',p.setting) ORDER BY p.recorded_at),'[]'::jsonb) FROM public.ritnome_participant_progress p WHERE p.handle_id=p_handle AND p.personal_bpm IS NOT NULL),
  'by_activity',(SELECT coalesce(jsonb_agg(jsonb_build_object('activity',q.activity_key,'setting',q.setting,'runs',q.n,'baseline',q.baseline,'latest',q.latest,'latest_bpm',q.latest_bpm) ORDER BY q.activity_key,q.setting),'[]'::jsonb)
   FROM (SELECT p.activity_key,p.setting,count(*) n,
     (SELECT jsonb_agg(x.result ORDER BY x.recorded_at) FROM (SELECT * FROM public.ritnome_participant_progress y WHERE y.handle_id=p_handle AND y.activity_key=p.activity_key AND y.setting=p.setting ORDER BY y.recorded_at LIMIT 4) x) baseline,
     (SELECT x.result FROM public.ritnome_participant_progress x WHERE x.handle_id=p_handle AND x.activity_key=p.activity_key AND x.setting=p.setting ORDER BY x.recorded_at DESC LIMIT 1) latest,
     (SELECT x.personal_bpm FROM public.ritnome_participant_progress x WHERE x.handle_id=p_handle AND x.activity_key=p.activity_key AND x.setting=p.setting AND x.personal_bpm IS NOT NULL ORDER BY x.recorded_at DESC LIMIT 1) latest_bpm
    FROM public.ritnome_participant_progress p WHERE p.handle_id=p_handle GROUP BY p.activity_key,p.setting) q)) INTO out;
 RETURN out;
END $$;
COMMIT;
