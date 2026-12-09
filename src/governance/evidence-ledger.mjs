import { randomUUID } from "node:crypto";
import { canonicalJson, sha256 } from "./canonical-json.mjs";

function hashable(record) {
  const { hash, ...body } = record;
  return body;
}

export class EvidenceLedger {
  #records = [];

  append(event) {
    const previousHash = this.#records.at(-1)?.hash ?? "GENESIS";
    const record = {
      ...event,
      evidenceId: randomUUID(),
      sequence: this.#records.length + 1,
      recordedAt: new Date().toISOString(),
      previousHash
    };
    record.hash = sha256(canonicalJson(hashable(record)));
    this.#records.push(Object.freeze(record));
    return record;
  }

  consumeOnce(replayKeyDigest, event) {
    if (this.#records.some((record) =>
      record.type === "approval_consumed" && (record.replayKeyDigest === replayKeyDigest\n        || (record.identityId === event.identityId && record.approvalId === event.approvalId))
    )) return { consumed: false, record: null };
    const record = this.append({ type: "approval_consumed", ...event, replayKeyDigest });
    return { consumed: true, record };
  }

  list({ requestId } = {}) {
    const records = requestId
      ? this.#records.filter((record) => record.requestId === requestId)
      : this.#records;
    return records.map((record) => ({ ...record }));
  }

  verify(records = this.#records) {
    let previousHash = "GENESIS";
    for (let index = 0; index < records.length; index += 1) {
      const record = records[index];
      if (record.sequence !== index + 1 || record.previousHash !== previousHash) {
        return { valid: false, failedAt: index + 1, reason: "CHAIN_LINK_MISMATCH" };
      }
      if (sha256(canonicalJson(hashable(record))) !== record.hash) {
        return { valid: false, failedAt: index + 1, reason: "RECORD_HASH_MISMATCH" };
      }
      previousHash = record.hash;
    }
    return { valid: true, recordsVerified: records.length };
  }
}
