-- Ritnome institutional — public free-trial request form (additive; no existing table, function or grant is changed).
-- Requests land in a service-role-only table. Browsers never reach it directly: only the institutional server, through these functions.
BEGIN;
CREATE TABLE public.ritnome_trial_request(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 institution text NOT NULL CHECK(char_length(institution) BETWEEN 2 AND 160),
 municipality text NOT NULL CHECK(char_length(municipality) BETWEEN 2 AND 80),
 contact_name text NOT NULL CHECK(char_length(contact_name) BETWEEN 2 AND 120),
 email text NOT NULL CHECK(char_length(email) BETWEEN 5 AND 254 AND email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$'),
 email_norm text NOT NULL CHECK(email_norm=lower(email_norm)),
 phone text NOT NULL CHECK(char_length(phone) BETWEEN 7 AND 30),
 language text NOT NULL DEFAULT 'es' CHECK(language IN ('es','en')),
 status text NOT NULL DEFAULT 'new' CHECK(status IN ('new','contacted','invited','closed')),
 note text CHECK(note IS NULL OR char_length(note)<=1000),
 ip_hash text CHECK(ip_hash IS NULL OR ip_hash ~ '^[0-9a-f]{32}$')
);
-- One open request per email: repeat submissions are absorbed, not stored twice.
CREATE UNIQUE INDEX ritnome_trial_request_open_email ON public.ritnome_trial_request(email_norm) WHERE status IN ('new','contacted','invited');
CREATE INDEX ritnome_trial_request_created ON public.ritnome_trial_request(created_at DESC);
CREATE INDEX ritnome_trial_request_ip ON public.ritnome_trial_request(ip_hash,created_at) WHERE ip_hash IS NOT NULL;
ALTER TABLE public.ritnome_trial_request ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ritnome_trial_request FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.ritnome_trial_request TO service_role;
-- Platform administrators who may read and manage incoming requests (not facility owners or staff).
CREATE TABLE public.ritnome_platform_admin(user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,added_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.ritnome_platform_admin ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ritnome_platform_admin FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.ritnome_platform_admin TO service_role;

CREATE FUNCTION public.ritnome_trial_request_submit(p_payload jsonb,p_ip_hash text) RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE n int;
BEGIN
 IF p_ip_hash IS NOT NULL AND (SELECT count(*) FROM public.ritnome_trial_request WHERE ip_hash=p_ip_hash AND created_at>now()-interval '1 hour')>=3 THEN RETURN 'rate_limited'; END IF;
 IF (SELECT count(*) FROM public.ritnome_trial_request WHERE created_at>now()-interval '1 day')>=200 THEN RETURN 'rate_limited'; END IF;
 INSERT INTO public.ritnome_trial_request(institution,municipality,contact_name,email,email_norm,phone,language,ip_hash)
 VALUES(btrim(p_payload->>'institution'),btrim(p_payload->>'municipality'),btrim(p_payload->>'contact_name'),btrim(p_payload->>'email'),lower(btrim(p_payload->>'email')),btrim(p_payload->>'phone'),coalesce(p_payload->>'language','es'),p_ip_hash)
 ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN CASE WHEN n=1 THEN 'created' ELSE 'duplicate' END;
EXCEPTION WHEN check_violation OR not_null_violation THEN RETURN 'invalid';
END $$;
CREATE FUNCTION public.ritnome_trial_admin(p_user uuid,p_session uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT ritnome_private.session_valid(p_user,p_session) AND EXISTS(SELECT 1 FROM public.ritnome_platform_admin a WHERE a.user_id=p_user);
$$;
CREATE FUNCTION public.ritnome_trial_inbox(p_user uuid,p_session uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF NOT public.ritnome_trial_admin(p_user,p_session) THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('new_count',(SELECT count(*) FROM public.ritnome_trial_request WHERE status='new'),
  'requests',(SELECT coalesce(jsonb_agg(to_jsonb(r) - 'ip_hash' - 'email_norm' ORDER BY r.created_at DESC),'[]'::jsonb) FROM (SELECT * FROM public.ritnome_trial_request ORDER BY created_at DESC LIMIT 500) r));
END $$;
CREATE FUNCTION public.ritnome_trial_request_update(p_user uuid,p_session uuid,p_id uuid,p_status text,p_note text) RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE n int;
BEGIN
 IF NOT public.ritnome_trial_admin(p_user,p_session) THEN RETURN 'denied'; END IF;
 IF p_status NOT IN ('new','contacted','invited','closed') OR (p_note IS NOT NULL AND char_length(p_note)>1000) THEN RETURN 'invalid'; END IF;
 UPDATE public.ritnome_trial_request SET status=p_status,note=p_note,updated_at=now() WHERE id=p_id;
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN CASE WHEN n=1 THEN 'ok' ELSE 'not_found' END;
EXCEPTION WHEN unique_violation THEN RETURN 'conflict';
END $$;
REVOKE ALL ON FUNCTION public.ritnome_trial_request_submit(jsonb,text),public.ritnome_trial_admin(uuid,uuid),public.ritnome_trial_inbox(uuid,uuid),public.ritnome_trial_request_update(uuid,uuid,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.ritnome_trial_request_submit(jsonb,text),public.ritnome_trial_admin(uuid,uuid),public.ritnome_trial_inbox(uuid,uuid),public.ritnome_trial_request_update(uuid,uuid,uuid,text,text) TO service_role;
COMMIT;
