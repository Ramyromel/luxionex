import { createHash } from "node:crypto";

function normalize(value) {
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().filter((key) => value[key] !== undefined).map((key) => [key, normalize(value[key])]));
  }
  return value;
}

export function canonicalJson(value) {
  const encoded = JSON.stringify(value);
  if (encoded === undefined) throw new TypeError("Value is not JSON serializable");
  return JSON.stringify(normalize(JSON.parse(encoded)));
}

export function sha256(value) {
  return createHash("sha256").update(typeof value === "string" ? value : canonicalJson(value)).digest("hex");
}

export function isJsonSerializable(value) {
  try {
    return JSON.stringify(value) !== undefined;
  } catch {
    return false;
  }
}
