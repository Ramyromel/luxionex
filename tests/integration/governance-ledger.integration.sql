\set ON_ERROR_STOP on
BEGIN;

INSERT INTO public.governance_actors (actor_id, key_id, public_key_pem, status, roles, scopes)
VALUES
  ('integration-actor', 'integration-actor-key', 'test-key-not-used-by-sql', 'active', ARRAY['executor'], ARRAY['github.repo']),
  ('integration-approver', 'integration-approver-key', 'test-key-not-used-by-sql', 'active', ARRAY['approver'], ARRAY['github.repo']);

INSERT INTO public.governance_approvals (
  approval_id, approver_actor_id, approver_key_id, request_id, action_id, resource,
  payload_digest, policy_version, nonce, expires_at, signature
) VALUES (
  'integration-approval-0001', 'integration-approver', 'integration-approver-key',
  'integration-request-1', 'github.repo', 'repo:owner/name', repeat('a',64),
  'policy-1', 'integration-approval-nonce-0001', now() + interval '5 minutes', 'not-verified-in-sql'
);

SELECT public.prepare_governed_execution(
  'integration-actor', 'integration-actor-key', 'integration-identity-nonce-0001',
  'integration-request-1', 'integration-approval-0001', 'github.repo', 'repo:owner/name',
  repeat('a',64), 'policy-1', 'integration-approver-key',
  '00000000-0000-4000-8000-000000000001', repeat('0',64), repeat('b',64),
  jsonb_build_object('type','execution.intent','requestId','integration-request-1',
    'actorId','integration-actor','actionId','github.repo','resource','repo:owner/name',
    'payloadDigest',repeat('a',64),'policyVersion','policy-1',
    'approvalId','integration-approval-0001','identityNonce','integration-identity-nonce-0001')
);

DO $test$
BEGIN
  IF (SELECT consumed_at IS NULL FROM public.governance_approvals WHERE approval_id='integration-approval-0001') THEN
    RAISE EXCEPTION 'INTEGRATION_APPROVAL_NOT_CONSUMED';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.governance_identity_nonces WHERE actor_id='integration-actor' AND nonce='integration-identity-nonce-0001') THEN
    RAISE EXCEPTION 'INTEGRATION_NONCE_NOT_RECORDED';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.governance_evidence WHERE evidence_id='00000000-0000-4000-8000-000000000001' AND hash_version=2) THEN
    RAISE EXCEPTION 'INTEGRATION_INTENT_NOT_RECORDED_OR_HASH_VERSION_NOT_SET';
  END IF;
END;
$test$;

-- A row whose denormalized columns disagree with the signed event must be rejected.
DO $test$
BEGIN
  BEGIN
    INSERT INTO public.governance_evidence (
      evidence_id,event_type,request_id,actor_id,action_id,resource,payload_digest,
      previous_hash,entry_hash,event
    ) VALUES (
      '00000000-0000-4000-8000-000000000002','execution.outcome','wrong-request',
      'integration-actor','github.repo','repo:owner/name',repeat('a',64),repeat('b',64),
      repeat('c',64),jsonb_build_object('type','execution.outcome','requestId','different-request',
      'actorId','integration-actor','actionId','github.repo','resource','repo:owner/name','payloadDigest',repeat('a',64))
    );
    RAISE EXCEPTION 'INTEGRATION_METADATA_MISMATCH_WAS_ACCEPTED';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'INTEGRATION_METADATA_MISMATCH_WAS_ACCEPTED' THEN RAISE; END IF;
    IF SQLERRM <> 'EVIDENCE_EVENT_METADATA_MISMATCH' THEN RAISE; END IF;
  END;
END;
$test$;

-- Replay must fail and the failed transaction must not consume another nonce.
DO $test$
BEGIN
  BEGIN
    PERFORM public.prepare_governed_execution(
      'integration-actor','integration-actor-key','integration-identity-nonce-0002',
      'integration-request-1','integration-approval-0001','github.repo','repo:owner/name',
      repeat('a',64),'policy-1','integration-approver-key',
      '00000000-0000-4000-8000-000000000003',repeat('b',64),repeat('c',64),
      jsonb_build_object('type','execution.intent','requestId','integration-request-1',
        'actorId','integration-actor','actionId','github.repo','resource','repo:owner/name',
        'payloadDigest',repeat('a',64),'policyVersion','policy-1',
        'approvalId','integration-approval-0001','identityNonce','integration-identity-nonce-0002')
    );
    RAISE EXCEPTION 'INTEGRATION_APPROVAL_REPLAY_WAS_ACCEPTED';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM = 'INTEGRATION_APPROVAL_REPLAY_WAS_ACCEPTED' THEN RAISE; END IF;
    IF SQLERRM NOT LIKE 'APPROVAL_REPLAY_EXPIRED_OR_CONTEXT_MISMATCH%' THEN RAISE; END IF;
  END;
  IF EXISTS (SELECT 1 FROM public.governance_identity_nonces WHERE actor_id='integration-actor' AND nonce='integration-identity-nonce-0002') THEN
    RAISE EXCEPTION 'INTEGRATION_FAILED_REPLAY_CONSUMED_NONCE';
  END IF;
END;
$test$;

ROLLBACK;
