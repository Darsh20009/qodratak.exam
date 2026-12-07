import assert from "node:assert/strict";
import { test } from "node:test";
import { EventEmitter } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { WASocket } from "@whiskeysockets/baileys";
import {
  encryptSession, decryptSession, openMongoSession,
  hasRestorableWhatsAppCredentials, mongoSessionStorageInfo,
  WhatsAppSessionError, type SessionCollection, type SessionDocument, type SessionHandle,
} from "../src/services/whatsappSessionStore";
import { WhatsAppConnection } from "../src/services/whatsappConnection";

// No real connection, database, phone, credentials, QR, or outgoing messages.
class MemoryCollection implements SessionCollection {
  doc: any = null;
  matches(filter: any) {
    if (!this.doc) return false;
    for (const [key, value] of Object.entries(filter) as any) {
      if (key === "$or") { if (!value.some((f: any) => this.matches(f))) return false; }
      else if (value && typeof value === "object" && !(value instanceof Date)) {
        if ("$exists" in value && (this.doc[key] !== undefined) !== value.$exists) return false;
        if ("$lt" in value && !(this.doc[key] < value.$lt)) return false;
        if ("$gt" in value && !(this.doc[key] > value.$gt)) return false;
      } else if (this.doc[key] !== value) return false;
    }
    return true;
  }
  async findOne(filter: any): Promise<SessionDocument | null> {
    return this.matches(filter) ? structuredClone(this.doc) : null;
  }
  async updateOne(filter: any, update: any, options?: any) {
    let inserted = false;
    if (!this.doc && options?.upsert) { this.doc = { _id: filter._id }; inserted = true; }
    if (!this.matches(filter)) return { matchedCount: 0 };
    if (inserted) Object.assign(this.doc, structuredClone(update.$setOnInsert));
    Object.assign(this.doc, structuredClone(update.$set));
    for (const key of Object.keys(update.$unset || {})) delete this.doc[key];
    return { matchedCount: 1 };
  }
  async findOneAndUpdate(filter: any, update: any) {
    if (!(await this.updateOne(filter, update)).matchedCount) return null;
    return structuredClone(this.doc);
  }
  async deleteOne(filter: any) {
    if (!this.matches(filter)) return { deletedCount: 0 };
    this.doc = null;
    return { deletedCount: 1 };
  }
}

const key = Buffer.alloc(32, 7);
const delay = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

test("encrypted snapshots preserve Buffer values, randomize IVs, and reject tampering/wrong key/session", () => {
  const fixture = { privateKey: Buffer.from("synthetic-test-key") };
  const encrypted = encryptSession(fixture, key, "test");
  assert.ok(!encrypted.includes("synthetic-test-key"));
  assert.notEqual(encrypted, encryptSession(fixture, key, "test"));
  assert.deepEqual(decryptSession(encrypted, key, "test"), fixture);
  assert.throws(() => decryptSession(encrypted, Buffer.alloc(32, 8), "test"), /لم تُحذف/);
  assert.throws(() => decryptSession(encrypted, key, "other"), /لم تُحذف/);
  assert.throws(() => decryptSession(encrypted.slice(0, -10), key, "test"), /لم تُحذف/);
});

test("registered credentials and Signal keys survive a process-style close/reopen without files", async () => {
  const db = new MemoryCollection();
  const first = await openMongoSession(db, key, "test");
  first.state.creds.registered = true;
  await first.state.keys.set({ session: { peer: Buffer.from("synthetic-peer") } } as any);
  await first.saveCreds();
  const snapshot = db.doc.payload;
  await first.close();
  const second = await openMongoSession(db, key, "test");
  assert.equal(second.state.creds.registered, true);
  assert.deepEqual((await second.state.keys.get("session", ["peer"])).peer, Buffer.from("synthetic-peer"));
  assert.ok(snapshot);
  assert.equal(db.doc.registered, true);
  await second.close();
});

test("QR-shaped credentials with me and registered=false are restored automatically after restart", async () => {
  const db = new MemoryCollection();
  const first = await openMongoSession(db, key, "qr-test");
  first.state.creds.registered = false;
  first.state.creds.me = { id: "10000000000@s.whatsapp.net", name: "Synthetic QR fixture" };
  await first.saveCreds();
  assert.equal(db.doc.registered, true);
  await first.close();
  const restarted = fixture();
  restarted.manager = new WhatsAppConnection({
    openSession: () => openMongoSession(db, key, "qr-test"),
    makeSocket: (session) => {
      assert.equal(session.state.creds.registered, false);
      assert.equal(session.state.creds.me?.id, "10000000000@s.whatsapp.net");
      assert.equal(hasRestorableWhatsAppCredentials(session.state.creds), true);
      return {
        ev: new EventEmitter(), end: () => undefined,
      } as unknown as WASocket;
    },
    renderQr: async () => { throw new Error("QR must not be needed for restore"); },
    onMessages: () => undefined, removeLegacy: async () => undefined, report: () => undefined,
  });
  const info = await mongoSessionStorageInfo(db, key, "qr-test");
  await restarted.manager.restore(info);
  assert.equal(restarted.manager.getStatus().state, "connecting");
  await restarted.manager.disconnect();
});

test("old QR snapshots with false pairing metadata are repaired without modifying their payload", async () => {
  const db = new MemoryCollection();
  db.doc = {
    _id: "old-qr", registered: false,
    payload: encryptSession({ "creds.json": { me: { id: "10000000000@s.whatsapp.net" }, registered: false } }, key, "old-qr"),
  };
  const payload = db.doc.payload;
  const info = await mongoSessionStorageInfo(db, key, "old-qr");
  assert.equal(info.hasSavedSession, true);
  assert.equal(db.doc.registered, true);
  assert.equal(db.doc.payload, payload);
  assert.equal(db.doc.owner, undefined);
  const restored = await openMongoSession(db, key, "old-qr");
  assert.equal(restored.state.creds.registered, false);
  assert.equal(restored.state.creds.me?.id, "10000000000@s.whatsapp.net");
  await restored.close();
});

test("overlapping servers cannot own or clear the same session; expired owners cannot write", async () => {
  const db = new MemoryCollection();
  const first = await openMongoSession(db, key, "test");
  await assert.rejects(openMongoSession(db, key, "test"), (e: any) => e.code === "session_busy");
  db.doc.leaseUntil = new Date(0);
  const second = await openMongoSession(db, key, "test");
  await assert.rejects(first.saveCreds(), (e: any) => e.code === "session_lease_lost");
  await assert.rejects(first.clear(), (e: any) => e.code === "session_lease_lost");
  await first.close(); // Closing the expired owner must not unlock the new owner.
  assert.ok(db.doc.owner);
  await second.renew();
  await second.close();
});

test("decryption failures preserve the ciphertext and release ownership", async () => {
  const db = new MemoryCollection();
  const first = await openMongoSession(db, key, "test");
  await first.close();
  const payload = db.doc.payload;
  await assert.rejects(openMongoSession(db, Buffer.alloc(32, 9), "test"), (e: any) => e.code === "session_decryption_failed");
  assert.equal(db.doc.payload, payload);
  assert.equal(db.doc.owner, undefined);
});

test("legacy import is additive and confirmed unlink prevents stale files resurrecting the session", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "whatsapp-synthetic-"));
  const legacy = JSON.stringify({ registered: true, synthetic: "legacy-fixture" });
  await writeFile(path.join(directory, "creds.json"), legacy);
  const db = new MemoryCollection();
  try {
    const first = await openMongoSession(db, key, "test", directory);
    assert.equal(first.state.creds.registered, true);
    assert.equal(await readFile(path.join(directory, "creds.json"), "utf8"), legacy);
    await first.markPairingRequired();
    await first.close();
    const revoked = await openMongoSession(db, key, "test", directory);
    assert.equal(revoked.requiresPairing, true);
    await revoked.clear();
    assert.equal(db.doc.payload, undefined);
    const fresh = await openMongoSession(db, key, "test", directory);
    assert.equal(Boolean(fresh.state.creds.registered), false);
    assert.equal(fresh.requiresPairing, false);
    await fresh.close();
  } finally { await rm(directory, { recursive: true, force: true }); }
});

function fixture(options: { qrLifetimeMs?: number; renderQr?: (qr: string) => Promise<string> } = {}) {
  const counts = { save: 0, clear: 0, close: 0, revoked: 0, logout: 0, removedLegacy: 0, renew: 0 };
  const sockets: Array<WASocket & { ev: EventEmitter }> = [];
  const reports: string[] = [];
  const handle: SessionHandle = {
    persistent: true, requiresPairing: false,
    state: { creds: { registered: false }, keys: {} } as any,
    saveCreds: async () => { counts.save++; },
    close: async () => { counts.close++; },
    clear: async () => { counts.clear++; },
    renew: async () => { counts.renew++; },
    markPairingRequired: async () => { counts.revoked++; },
  };
  const manager = new WhatsAppConnection({
    openSession: async () => handle,
    makeSocket: () => {
      const socket = {
        ev: new EventEmitter(), user: { id: "10000000000:1@s.whatsapp.net" },
        end: () => undefined, logout: async () => { counts.logout++; },
      } as unknown as WASocket & { ev: EventEmitter };
      sockets.push(socket);
      return socket;
    },
    renderQr: options.renderQr || (async () => "data:image/png;base64,synthetic"),
    onMessages: () => undefined,
    removeLegacy: async () => { counts.removedLegacy++; },
    report: (code) => reports.push(code),
    retryBaseMs: 5, qrLifetimeMs: options.qrLifetimeMs ?? 10_000,
  });
  return { manager, counts, sockets, handle, reports };
}

test("repeated connect requests do not reset the QR or create competing sockets", async () => {
  const { manager, sockets } = fixture();
  try {
    await Promise.all([manager.connect(), manager.connect(), manager.connect()]);
    assert.equal(sockets.length, 1);
    sockets[0].ev.emit("connection.update", { qr: "synthetic" });
    await delay();
    assert.equal(manager.getStatus().state, "waiting_for_qr");
    assert.ok(manager.getStatus().qrExpiresAt);
    await manager.connect();
    assert.equal(sockets.length, 1);
  } finally { await manager.disconnect(); }
});

test("temporary disconnect and restart never log out or erase saved credentials", async () => {
  const { manager, sockets, counts, handle } = fixture();
  await manager.connect();
  handle.state.creds.registered = true;
  sockets[0].ev.emit("connection.update", { connection: "open" });
  await delay();
  assert.equal(manager.getStatus().state, "connected");
  await manager.disconnect();
  await manager.connect();
  sockets[0].ev.emit("connection.update", { connection: "close", lastDisconnect: { error: { output: { statusCode: 401 } } } });
  await delay();
  assert.equal(manager.getStatus().state, "connecting"); // Old socket cannot overwrite the new one.
  assert.equal(counts.clear, 0);
  assert.equal(counts.logout, 0);
  assert.equal(counts.revoked, 0);
  await manager.disconnect();
});

test("transient transport failures reconnect using the retained session", async () => {
  const { manager, sockets, counts, handle } = fixture();
  handle.state.creds.registered = true;
  await manager.connect();
  sockets[0].ev.emit("connection.update", { connection: "close", lastDisconnect: { error: { output: { statusCode: 428 } } } });
  await delay(25);
  assert.equal(sockets.length, 2);
  assert.equal(counts.clear, 0);
  assert.equal(counts.logout, 0);
  await manager.disconnect();
});

test("HTTP 405 transport failures retry without deleting the saved WhatsApp session", async () => {
  const { manager, sockets, counts, handle } = fixture();
  handle.state.creds.registered = true;
  await manager.connect();
  sockets[0].ev.emit("connection.update", {
    connection: "close",
    lastDisconnect: { error: { output: { statusCode: 405 } } },
  });
  await delay(25);
  assert.equal(sockets.length, 2);
  assert.equal(counts.clear, 0);
  assert.equal(counts.logout, 0);
  await manager.disconnect();
});

test("QR-paired session timeout reconnects even though registered remains false", async () => {
  const { manager, sockets, counts, handle } = fixture();
  handle.state.creds.registered = false;
  handle.state.creds.me = { id: "10000000000@s.whatsapp.net", name: "Synthetic QR fixture" };
  await manager.restore({ hasSavedSession: true, requiresPairing: false });
  sockets[0].ev.emit("connection.update", { connection: "close", lastDisconnect: { error: { output: { statusCode: 408 } } } });
  await delay(25);
  assert.equal(sockets.length, 2);
  assert.equal(manager.getStatus().state, "connecting");
  assert.equal(counts.clear, 0);
  await manager.disconnect();
});

test("revoked QR sessions are retained but not restored automatically", async () => {
  const { manager, sockets } = fixture();
  await manager.restore({ hasSavedSession: true, requiresPairing: true });
  assert.equal(sockets.length, 0);
  assert.equal(manager.getStatus().state, "disconnected");
});

test("remote logout retains credentials and requires a deliberate unlink", async () => {
  const { manager, sockets, counts } = fixture();
  await manager.connect();
  sockets[0].ev.emit("connection.update", { connection: "close", lastDisconnect: { error: { output: { statusCode: 401 } } } });
  await delay();
  assert.equal(manager.getStatus().state, "pairing_required");
  assert.equal(counts.revoked, 1);
  assert.equal(counts.clear, 0);
  await manager.disconnect(true);
  assert.equal(counts.clear, 1);
  assert.equal(counts.removedLegacy, 1);
});

test("expired QR is hidden and refresh replaces the socket without deleting credentials", async () => {
  const { manager, sockets, counts } = fixture({ qrLifetimeMs: 5 });
  await manager.connect();
  sockets[0].ev.emit("connection.update", { qr: "synthetic" });
  await delay(20);
  assert.equal(manager.getStatus().state, "qr_expired");
  assert.equal(manager.getStatus().qrDataUrl, null);
  await manager.connect();
  assert.equal(sockets.length, 2);
  assert.equal(counts.clear, 0);
  await manager.disconnect();
});

test("an outdated asynchronous QR cannot overwrite a later connection event", async () => {
  let finish!: (value: string) => void;
  const { manager, sockets } = fixture({ renderQr: () => new Promise((resolve) => { finish = resolve; }) });
  await manager.connect();
  sockets[0].ev.emit("connection.update", { qr: "synthetic" });
  await delay();
  sockets[0].ev.emit("connection.update", { connection: "open" });
  finish("data:image/png;base64,stale");
  await delay();
  assert.equal(manager.getStatus().state, "connected");
  assert.equal(manager.getStatus().qrDataUrl, null);
  await manager.disconnect();
});

test("QR encoding and credential persistence failures show safe actionable errors", async () => {
  const first = fixture({ renderQr: async () => { throw new Error("raw-sensitive-transport-error"); } });
  await first.manager.connect();
  first.sockets[0].ev.emit("connection.update", { qr: "synthetic" });
  await delay();
  assert.equal(first.manager.getStatus().state, "error");
  assert.ok(!JSON.stringify(first.manager.getStatus()).includes("raw-sensitive"));
  assert.equal(first.counts.clear, 0);
  const second = fixture();
  second.handle.saveCreds = async () => { throw new WhatsAppSessionError("session_lease_lost", "safe test message"); };
  await second.manager.connect();
  second.sockets[0].ev.emit("creds.update", {});
  await delay();
  assert.equal(second.manager.getStatus().errorCode, "session_lease_lost");
  assert.equal(second.counts.clear, 0);
});
