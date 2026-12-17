#!/usr/bin/env bash
set -euo pipefail

psql -v ON_ERROR_STOP=1 <<'SQL'
INSERT INTO public.governance_actors (actor_id,key_id,public_key_pem,status,roles,scopes)
VALUES
 ('concurrency-actor','concurrency-actor-key','test-key-not-used-by-sql','active',ARRAY['executor'],ARRAY['github.repo']),
 ('concurrency-approver','concurrency-approver-key','test-key-not-used-by-sql','active',ARRAY['approver'],ARRAY['github.repo']);

INSERT INTO public.governance_approvals (
 approval_id,approver_actor_id,approver_key_id,request_id,action_id,resource,
 payload_digest,policy_version,nonce,expires_at,signature
) VALUES (
 'concurrency-approval-0001','concurrency-approver','concurrency-approver-key',
 'concurrency-request','github.repo','repo:owner/concurrency',repeat('d',64),
 'policy-1','concurrency-approval-nonce-0001',now()+interval '5 minutes','not-verified-in-sql'
);
SQL

tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"' EXIT
for i in $(seq 1 20); do
  (
    set +e
    psql -qAt -v ON_ERROR_STOP=1 -c "
      SELECT public.prepare_governed_execution(
        'concurrency-actor','concurrency-actor-key','concurrency-identity-nonce-$i',
        'concurrency-request','concurrency-approval-0001','github.repo','repo:owner/concurrency',
        repeat('d',64),'policy-1','concurrency-approver-key',
        gen_random_uuid(), (SELECT last_hash FROM public.governance_evidence_head WHERE singleton=TRUE),
        repeat('e',64),
        jsonb_build_object('type','execution.intent','requestId','concurrency-request',
          'actorId','concurrency-actor','actionId','github.repo','resource','repo:owner/concurrency',
          'payloadDigest',repeat('d',64),'policyVersion','policy-1',
          'approvalId','concurrency-approval-0001','identityNonce','concurrency-identity-nonce-$i')
      );" >"$tmp_dir/$i.out" 2>&1
    status=$?
    echo "$status" >"$tmp_dir/$i.status"
  ) &
done
wait

successes=0
for i in $(seq 1 20); do
  if [[ "$(cat "$tmp_dir/$i.status")" == "0" ]]; then successes=$((successes + 1)); fi
done
if [[ "$successes" -ne 1 ]]; then
  echo "Expected exactly one successful approval consumption; observed $successes"
  cat "$tmp_dir"/*.out
  exit 1
fi
echo "PASS: exactly one of 20 concurrent consumers succeeded."
