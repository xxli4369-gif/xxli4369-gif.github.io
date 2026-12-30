import assert from "node:assert/strict";
import { normalizeEmail, normalizePhone, parseIdentifier, normalizeDisplayName, maskPhone, maskEmail } from "../project-results/identity.mjs";

assert.equal(normalizeEmail("  User.Name+tag@Example.COM  "), "user.name+tag@example.com");
assert.equal(normalizeEmail("not-an-email"), null);
assert.equal(normalizeEmail("a..b@example.com"), null);
assert.equal(normalizePhone("+86 199-0000-0666"), "19900000666");
assert.equal(normalizePhone("8619900000666"), "19900000666");
assert.equal(normalizePhone("12345"), null);
assert.deepEqual(parseIdentifier("User@Example.com"), { type: "email", value: "user@example.com", key: "email:user@example.com" });
assert.deepEqual(parseIdentifier("199 0000 0666"), { type: "phone", value: "19900000666", key: "phone:19900000666" });
assert.equal(parseIdentifier("my nickname"), null);
assert.equal(normalizeDisplayName("  小 芯\t创作者  "), "小 芯 创作者");
assert.equal(normalizeDisplayName(""), null);
assert.equal(normalizeDisplayName("x".repeat(31)), null);
assert.equal(normalizeDisplayName("bad\u0000name"), null);
assert.equal(maskPhone("19900000666"), "199****0666");
assert.equal(maskEmail("creator@example.com"), "c***@example.com");
console.log("OK: phone/email identifiers are normalised; names and masks are bounded and display names cannot be login identifiers");
