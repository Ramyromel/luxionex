-- LUXIONEX governance ledger schema for Neon PostgreSQL.
-- Apply with a privileged migration role, never from a public request handler.
-- This migration is additive and does not modify Neon Auth objects.
-- Mutating execution must remain disabled until runtime credentials, actor
-- enrollment, independent review, and production verification are complete.

CREATE TABLE IF NOT EXISTS public.governance_actors (
  actor_id TEXT PRIMARY KEY,
  key_id TEXT NOT NULL UNIQUE,
  public_key_pem TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'revoked', 'suspended')),
  roles TEXT[] NOT NULL DEFAULT '{}',
  scopes TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  revoked_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.governance_approvals (
  approval_id TEXT PRIMARY KEY,
  approver_actor_id TEXT NOT NULL REFERENCES public.governance_actors(actor_id),
  approver_key_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  action_id TEXT NOT NULL,
  resource TEXT NOT NULL,
  payload_digest CHAR(64) NOT NULL,
  policy_version TEXT NOT NULL,
  nonce TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  signature TEXT NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.governance_identity_nonces (
  actor_id TEXT NOT NULL REFERENCES public.governance_actors(actor_id),
  nonce TEXT NOT NULL,
  request_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (actor_id, nonce)
);

CREATE TABLE IF NOT EXISTS public.governance_evidence (
  seq BIGSERIAL PRIMARY KEY,
  evidence_id UUID NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  request_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  action_id TEXT NOT NULL,
  resource TEXT NOT NULL,
  payload_digest CHAR(64) NOT NULL,
  previous_hash CHAR(64) NOT NULL,
  entry_hash CHAR(64) NOT NULL UNIQUE,
  event JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.governance_evidence_head (
  singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (singleton = TRUE),
  last_seq BIGINT NOT NULL DEFAULT 0,
  last_hash CHAR(64) NOT NULL
);

INSERT INTO public.governance_evidence_head (singleton, last_seq, last_hash)
VALUES (TRUE, 0, repeat('0', 64))
ON CONFLICT (singleton) DO NOTHING;

CREATE INDEX IF NOT EXISTS governance_approvals_lookup
  ON public.governance_approvals (request_id, action_id, consumed_at, expires_at);

CREATE INDEX IF NOT EXISTS governance_evidence_request
  ON public.governance_evidence (request_id, seq);

CREATE OR REPLACE FUNCTION public.append_governance_evidence(
  p_evidence_id UUID,
  p_event_type TEXT,
  p_request_id TEXT,
  p_actor_id TEXT,
  p_action_id TEXT,
  p_resource TEXT,
  p_payload_digest CHAR(64),
  p_previous_hash CHAR(64),
  p_entry_hash CHAR(64),
  p_event JSONB
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
  v_head public.governance_evidence_head%ROWTYPE;
  v_seq BIGINT;
BEGIN
  SELECT * INTO v_head
  FROM public.governance_evidence_head
  WHERE singleton = TRUE
  FOR UPDATE;

  IF NOT FOUND OR v_head.last_hash <> p_previous_hash THEN
    RAISE EXCEPTION 'EVIDENCE_HEAD_CONFLICT';
  END IF;

  INSERT INTO public.governance_evidence (
    evidence_id, event_type, request_id, actor_id, action_id, resource,
    payload_digest, previous_hash, entry_hash, event
  ) VALUES (
    p_evidence_id, p_event_type, p_request_id, p_actor_id, p_action_id, p_resource,
    p_payload_digest, p_previous_hash, p_entry_hash, p_event
  ) RETURNING seq INTO v_seq;

  UPDATE public.governance_evidence_head
  SET last_seq = v_seq, last_hash = p_entry_hash
  WHERE singleton = TRUE;

  RETURN p_evidence_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.prepare_governed_execution(
  p_actor_id TEXT,
  p_actor_key_id TEXT,
  p_identity_nonce TEXT,
  p_request_id TEXT,
  p_approval_id TEXT,
  p_action_id TEXT,
  p_resource TEXT,
  p_payload_digest CHAR(64),
  p_policy_version TEXT,
  p_approver_key_id TEXT,
  p_evidence_id UUID,
  p_previous_hash CHAR(64),
  p_entry_hash CHAR(64),
  p_event JSONB
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
  v_approval public.governance_approvals%ROWTYPE;
  v_actor public.governance_actors%ROWTYPE;
  v_approver public.governance_actors%ROWTYPE;
  v_head public.governance_evidence_head%ROWTYPE;
  v_seq BIGINT;
BEGIN
  SELECT * INTO v_actor
  FROM public.governance_actors
  WHERE actor_id = p_actor_id AND key_id = p_actor_key_id
  FOR SHARE;

  IF NOT FOUND OR v_actor.status <> 'active' OR NOT (p_action_id = ANY(v_actor.scopes)) THEN
    RAISE EXCEPTION 'IDENTITY_REVOKED_OR_SCOPE_CHANGED';
  END IF;

  INSERT INTO public.governance_identity_nonces (actor_id, nonce, request_id)
  VALUES (p_actor_id, p_identity_nonce, p_request_id);

  SELECT * INTO v_approval
  FROM public.governance_approvals
  WHERE approval_id = p_approval_id
  FOR UPDATE;

  IF NOT FOUND
    OR v_approval.consumed_at IS NOT NULL
    OR v_approval.expires_at <= now()
    OR v_approval.request_id <> p_request_id
    OR v_approval.action_id <> p_action_id
    OR v_approval.resource <> p_resource
    OR v_approval.payload_digest <> p_payload_digest
    OR v_approval.policy_version <> p_policy_version
    OR v_approval.approver_key_id <> p_approver_key_id
  THEN
    RAISE EXCEPTION 'APPROVAL_REPLAY_EXPIRED_OR_CONTEXT_MISMATCH';
  END IF;

  SELECT * INTO v_approver
  FROM public.governance_actors
  WHERE actor_id = v_approval.approver_actor_id AND key_id = p_approver_key_id
  FOR SHARE;

  IF NOT FOUND
    OR v_approver.status <> 'active'
    OR NOT ('approver' = ANY(v_approver.roles))
    OR NOT (p_action_id = ANY(v_approver.scopes))
  THEN
    RAISE EXCEPTION 'APPROVER_REVOKED_OR_SCOPE_CHANGED';
  END IF;

  UPDATE public.governance_approvals
  SET consumed_at = now()
  WHERE approval_id = p_approval_id AND consumed_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'APPROVAL_ALREADY_CONSUMED';
  END IF;

  SELECT * INTO v_head
  FROM public.governance_evidence_head
  WHERE singleton = TRUE
  FOR UPDATE;

  IF NOT FOUND OR v_head.last_hash <> p_previous_hash THEN
    RAISE EXCEPTION 'EVIDENCE_HEAD_CONFLICT';
  END IF;

  INSERT INTO public.governance_evidence (
    evidence_id, event_type, request_id, actor_id, action_id, resource,
    payload_digest, previous_hash, entry_hash, event
  ) VALUES (
    p_evidence_id, 'execution.intent', p_request_id, p_actor_id, p_action_id,
    p_resource, p_payload_digest, p_previous_hash, p_entry_hash, p_event
  ) RETURNING seq INTO v_seq;

  UPDATE public.governance_evidence_head
  SET last_seq = v_seq, last_hash = p_entry_hash
  WHERE singleton = TRUE;

  RETURN p_evidence_id;
END;
$function$;

-- A non-login group role: the deployment login must be separately provisioned
-- and explicitly granted membership after its identity has been verified.
DO $block$
DECLARE
  v_can_login BOOLEAN;
BEGIN
  SELECT rolcanlogin INTO v_can_login
  FROM pg_catalog.pg_roles
  WHERE rolname = 'luxionex_app';

  IF NOT FOUND THEN
    CREATE ROLE luxionex_app NOLOGIN;
  ELSIF v_can_login THEN
    RAISE EXCEPTION 'LUXIONEX_APP_ROLE_MUST_NOT_BE_A_LOGIN';
  END IF;
END;
$block$;

REVOKE ALL ON FUNCTION public.append_governance_evidence(UUID,TEXT,TEXT,TEXT,TEXT,TEXT,CHAR,CHAR,CHAR,JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.prepare_governed_execution(TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,CHAR,TEXT,TEXT,UUID,CHAR,CHAR,JSONB) FROM PUBLIC;

REVOKE ALL ON public.governance_actors, public.governance_approvals,
  public.governance_identity_nonces, public.governance_evidence,
  public.governance_evidence_head FROM PUBLIC;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO luxionex_app;
GRANT SELECT ON public.governance_actors, public.governance_approvals,
  public.governance_evidence, public.governance_evidence_head TO luxionex_app;
GRANT EXECUTE ON FUNCTION public.append_governance_evidence(UUID,TEXT,TEXT,TEXT,TEXT,TEXT,CHAR,CHAR,CHAR,JSONB)
  TO luxionex_app;
GRANT EXECUTE ON FUNCTION public.prepare_governed_execution(TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,TEXT,CHAR,TEXT,TEXT,UUID,CHAR,CHAR,JSONB)
  TO luxionex_app;
