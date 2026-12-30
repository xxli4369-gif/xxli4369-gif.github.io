import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes, createHash, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { createAccounts } from "../project-results/accounts.mjs";

const dir = await mkdtemp(join(tmpdir(), "chip-migrate-"));
const dbPath = join(dir, "local-preview.sqlite");
const salt = randomBytes(16).toString("hex");
const hash = await promisify(scrypt)("old-password-123", salt, 32, { N: 32768, r: 8, p: 2, maxmem: 64 * 1024 * 1024 });
const rawSession = "legacy-session-token-123";
const old = new DatabaseSync(dbPath);
old.exec("CREATE TABLE users(id TEXT PRIMARY KEY,phone TEXT NOT NULL UNIQUE,salt TEXT,hash BLOB,created INTEGER);" +
  "CREATE TABLE sessions(hash TEXT PRIMARY KEY,uid TEXT REFERENCES users(id) ON DELETE CASCADE,expires INTEGER);" +
  "CREATE TABLE files(uid TEXT REFERENCES users(id) ON DELETE CASCADE,id TEXT,name TEXT,parts INTEGER,wires INTEGER,updated INTEGER,revision INTEGER,body TEXT,PRIMARY KEY(uid,id));");
const uid = "legacy-user-0001";
old.prepare("INSERT INTO users VALUES(?,?,?,?,?)").run(uid, "13800138000", salt, hash, Date.now());
old.prepare("INSERT INTO sessions VALUES(?,?,?)").run(createHash("sha256").update(rawSession).digest("hex"), uid, Date.now() + 86400000);
old.prepare("INSERT INTO files VALUES(?,?,?,?,?,?,?,?)").run(uid, "legacy-file-001", "旧项目", 1, 0, Date.now(), 1, JSON.stringify({ type: "create", version: 1, name: "旧项目", parts: [], wires: [], drafts: [], custom: [] }));
old.close();

const env = { WORKBENCH_DATA_DIR: dir };
const service = createAccounts({
  publicOrigin: null, env, send: (res, status, data) => Object.assign(res, { status, data }),
  json: (req) => req.data, checkOrigin: () => {},
});
try {
  const res = { setHeader(k, v) { this.cookie = v; } };
  const req = { method: "GET", headers: { cookie: "chip_preview_sid=" + rawSession, host: "127.0.0.1:8765" }, socket: { remoteAddress: "127.0.0.1" } };
  await service.auth(req, res);
  assert.equal(res.data.user.id, uid);
  assert.match(res.data.user.name, /^用户/);
  assert.equal(res.data.user.phone, "138****8000");
  assert.equal(res.data.user.email, "");
  assert.equal(service.bootstrap({ ...req, url: "/create?cloud=legacy-file-001" }).doc.name, "旧项目");
  const login = { setHeader(k, v) { this.cookie = v; } };
  await service.auth({ method: "POST", data: { identifier: "13800138000", password: "old-password-123" }, headers: { origin: undefined, host: "127.0.0.1:8765" }, socket: { remoteAddress: "127.0.0.1" } }, login, "login");
  assert.equal(login.status, 200);
} finally {
  service.close();
}
const check = new DatabaseSync(dbPath);
const cols = check.prepare("PRAGMA table_info(users)").all();
assert.equal(cols.find((c) => c.name === "phone").notnull, 0);
assert.ok(cols.some((c) => c.name === "email"));
assert.ok(cols.some((c) => c.name === "display_name"));
assert.equal(check.prepare("SELECT count(*) n FROM files").get().n, 1);
assert.deepEqual(check.prepare("PRAGMA foreign_key_check").all(), []);
check.close();
console.log("OK: old phone-only SQLite accounts migrate without losing passwords, sessions, files or foreign keys; display-name default is set");
