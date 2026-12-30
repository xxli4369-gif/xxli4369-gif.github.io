// Login identifiers are deliberately limited to a Mainland mobile number or
// an email address. Display names are profile data and never login keys.
const EMAIL = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;

export function normalizePhone(raw) {
  if (typeof raw !== "string") return null;
  let value = raw.trim().replace(/[\s\-()]/g, "");
  if (value.startsWith("+86")) value = value.slice(3);
  else if (value.startsWith("0086")) value = value.slice(4);
  else if (value.startsWith("86") && value.length === 13) value = value.slice(2);
  return /^1[3-9]\d{9}$/.test(value) ? value : null;
}

export function normalizeEmail(raw) {
  if (typeof raw !== "string") return null;
  const value = raw.trim().toLowerCase();
  if (value.length > 254 || value.length < 6) return null;
  const at = value.lastIndexOf("@");
  if (at < 1 || at > 64 || value.indexOf("@") !== at) return null;
  const local = value.slice(0, at);
  if (local.startsWith(".") || local.endsWith(".") || local.includes("..")) return null;
  return EMAIL.test(value) ? value : null;
}

export function parseIdentifier(raw) {
  if (typeof raw !== "string") return null;
  const text = raw.trim();
  if (!text) return null;
  if (text.includes("@") || /[^\d\s()+\-]/.test(text)) {
    const value = normalizeEmail(text);
    return value ? { type: "email", value, key: "email:" + value } : null;
  }
  const value = normalizePhone(text);
  return value ? { type: "phone", value, key: "phone:" + value } : null;
}

export function normalizeDisplayName(raw) {
  if (typeof raw !== "string") return null;
  const value = raw.normalize("NFC").trim().replace(/\s+/g, " ");
  if (!value || value.length > 30 || /[\u0000-\u001f\u007f]/.test(value)) return null;
  return value;
}

export function maskPhone(value) {
  return typeof value === "string" && value
    ? value.slice(0, 3) + "****" + value.slice(-4)
    : "";
}

export function maskEmail(value) {
  if (typeof value !== "string" || !value.includes("@")) return "";
  const [local, domain] = value.split("@");
  return (local.slice(0, 1) || "*") + "***@" + domain;
}
