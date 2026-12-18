ALTER TABLE public.governance_evidence
  ADD COLUMN IF NOT EXISTS hash_version SMALLINT NOT NULL DEFAULT 1;

DO $constraint$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid = 'public.governance_evidence'::regclass
      AND conname = 'governance_evidence_hash_version_check'
  ) THEN
    ALTER TABLE public.governance_evidence
      ADD CONSTRAINT governance_evidence_hash_version_check CHECK (hash_version IN (1, 2));
  END IF;
END;
$constraint$;

-- Additive hardening for the existing governance ledger.
-- Apply only to an isolated validation branch first; never run against production
-- as part of an application deployment.

CREATE OR REPLACE FUNCTION public.enforce_governance_evidence_event_consistency()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public, pg_temp
AS $function$
BEGIN
  IF NEW.event->>'type' IS DISTINCT FROM NEW.event_type
    OR NEW.event->>'requestId' IS DISTINCT FROM NEW.request_id
    OR NEW.event->>'actorId' IS DISTINCT FROM NEW.actor_id
    OR NEW.event->>'actionId' IS DISTINCT FROM NEW.action_id
    OR NEW.event->>'resource' IS DISTINCT FROM NEW.resource
    OR NEW.event->>'payloadDigest' IS DISTINCT FROM NEW.payload_digest
  THEN
    RAISE EXCEPTION 'EVIDENCE_EVENT_METADATA_MISMATCH';
  END IF;
  IF TG_OP = 'INSERT' THEN NEW.hash_version := 2; END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS governance_evidence_event_consistency
  ON public.governance_evidence;
CREATE TRIGGER governance_evidence_event_consistency
BEFORE INSERT OR UPDATE ON public.governance_evidence
FOR EACH ROW
EXECUTE FUNCTION public.enforce_governance_evidence_event_consistency();

CREATE INDEX IF NOT EXISTS governance_identity_nonces_created_at
  ON public.governance_identity_nonces (created_at);

-- Identity proofs are accepted for at most 60 seconds (+ 30 seconds clock
-- skew). This privileged maintenance function may prune only rows older than
-- a conservative 24-hour retention window. It is intentionally not executable
-- by the application role; schedule it only from a trusted maintenance job.
CREATE OR REPLACE FUNCTION public.prune_governance_identity_nonces(
  p_before TIMESTAMPTZ DEFAULT now() - INTERVAL '24 hours'
) RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
DECLARE
  v_deleted BIGINT;
BEGIN
  IF p_before > now() - INTERVAL '24 hours' THEN
    RAISE EXCEPTION 'NONCE_RETENTION_WINDOW_TOO_SHORT';
  END IF;
  DELETE FROM public.governance_identity_nonces
  WHERE created_at < p_before;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$function$;

REVOKE ALL ON FUNCTION public.prune_governance_identity_nonces(TIMESTAMPTZ) FROM PUBLIC;
