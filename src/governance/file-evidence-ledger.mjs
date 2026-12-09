import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { mkdir, open, readFile, lstat, unlink } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { canonicalJson, sha256 } from "./canonical-json.mjs";

function hashable(record) {
  const { hash, ...body } = record;
  return body;
}

function verifyRecords(records) {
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

export class EvidenceLedgerError extends Error {
  constructor(code, message = code) {
    super(message);
    this.name = "EvidenceLedgerError";
    this.code = code;
  }
}

/**
 * Local append-only JSONL ledger.
 * Local cooperating processes share an exclusive lock. Stale locks fail closed.
 * This is not WORM storage and cannot resist a privileged filesystem attacker.
 */
export class FileEvidenceLedger {
  #filePath;
  #lockPath;
  #lockTimeoutMs;

  constructor({ filePath, lockTimeoutMs = 5000 } = {}) {
    if (typeof filePath !== "string" || filePath.trim() === "") throw new TypeError("filePath is required");
    if (!Number.isSafeInteger(lockTimeoutMs) || lockTimeoutMs < 1) throw new TypeError("lockTimeoutMs must be positive");
    this.#filePath = path.resolve(filePath);
    this.#lockPath = `${this.#filePath}.lock`;
    this.#lockTimeoutMs = lockTimeoutMs;
  }

  async #readRecords() {
    let content;
    try {
      const info = await lstat(this.#filePath);
      if (info.isSymbolicLink() || !info.isFile()) throw new EvidenceLedgerError("UNSAFE_LEDGER_FILE");
      content = await readFile(this.#filePath, "utf8");
    } catch (error) {
      if (error?.code === "ENOENT") return [];
      throw error;
    }
    if (content.length === 0) return [];
    if (!content.endsWith("\\n")) throw new EvidenceLedgerError("LEDGER_TRUNCATED_RECORD");
    return content.slice(0, -1).split("\\n").map((line, index) => {
      try { return JSON.parse(line); }
      catch { throw new EvidenceLedgerError("LEDGER_PARSE_FAILURE", `Invalid JSON at record ${index + 1}`); }
    });
  }

  async #withLock(operation) {
    await mkdir(path.dirname(this.#filePath), { recursive: true, mode: 0o700 });
    const token = randomUUID();
    const startedAt = Date.now();
    let lockHandle;
    while (!lockHandle) {
      try {
        lockHandle = await open(this.#lockPath, "wx", 0o600);
        await lockHandle.writeFile(token, "utf8");
        await lockHandle.sync();
      } catch (error) {
        if (lockHandle) await lockHandle.close().catch(() => {});
        if (error?.code !== "EEXIST") throw error;
        if (Date.now() - startedAt >= this.#lockTimeoutMs) throw new EvidenceLedgerError("LEDGER_LOCK_TIMEOUT");
        await delay(25);
      }
    }
    try {
      return await operation();
    } finally {
      await lockHandle.close().catch(() => {});
      try {
        if (await readFile(this.#lockPath, "utf8") === token) await unlink(this.#lockPath);
      } catch {
        // Never remove a lock whose ownership cannot be established.
      }
    }
  }

  async #appendUnlocked(event, records) {
    const previousHash = records.at(-1)?.hash ?? "GENESIS";
    const record = {
      ...event,
      evidenceId: randomUUID(),
      sequence: records.length + 1,
      recordedAt: new Date().toISOString(),
      previousHash
    };
    record.hash = sha256(canonicalJson(hashable(record)));

    let handle;
    try {
      handle = await open(
        this.#filePath,
        constants.O_WRONLY | constants.O_APPEND | constants.O_CREAT | (constants.O_NOFOLLOW ?? 0),
        0o600
      );
      await handle.writeFile(`${canonicalJson(record)}
`, "utf8");
      await handle.sync();
      const directoryHandle = await open(path.dirname(this.#filePath), constants.O_RDONLY);
      try { await directoryHandle.sync(); }
      finally { await directoryHandle.close(); }
    } finally {
      await handle?.close();
    }
    return { ...record };
  }

  async append(event) {
    return this.#withLock(async () => {
      const records = await this.#readRecords();
      if (!verifyRecords(records).valid) throw new EvidenceLedgerError("LEDGER_INTEGRITY_FAILURE");
      return this.#appendUnlocked(event, records);
    });
  }

  async consumeOnce(replayKeyDigest, event) {
    if (typeof replayKeyDigest !== "string" || !/^[a-f0-9]{64}$/.test(replayKeyDigest)) {
      throw new TypeError("replayKeyDigest must be a SHA-256 hex digest");
    }
    return this.#withLock(async () => {
      const records = await this.#readRecords();
      if (!verifyRecords(records).valid) throw new EvidenceLedgerError("LEDGER_INTEGRITY_FAILURE");
      if (records.some((record) =>
        record.type === "approval_consumed" && (record.replayKeyDigest === replayKeyDigest
          || (record.identityId === event.identityId && record.approvalId === event.approvalId))
      )) return { consumed: false, record: null };
      const record = await this.#appendUnlocked({
        type: "approval_consumed", ...event, replayKeyDigest
      }, records);
      return { consumed: true, record };
    });
  }

  async list({ requestId } = {}) {
    return this.#withLock(async () => {
      const records = await this.#readRecords();
      if (!verifyRecords(records).valid) throw new EvidenceLedgerError("LEDGER_INTEGRITY_FAILURE");
      const selected = requestId ? records.filter((record) => record.requestId === requestId) : records;
      return selected.map((record) => ({ ...record }));
    });
  }

  async verify() {
    return this.#withLock(async () => {
      try { return verifyRecords(await this.#readRecords()); }
      catch (error) {
        return {
          valid: false, failedAt: null,
          reason: error instanceof EvidenceLedgerError ? error.code : "LEDGER_READ_FAILURE"
        };
      }
    });
  }

  get storagePath() { return this.#filePath; }
}
