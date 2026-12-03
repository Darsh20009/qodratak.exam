import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import mongoose from "mongoose";
import {
  BufferJSON, initAuthCreds, proto, useMultiFileAuthState,
  type AuthenticationState,
} from "@whiskeysockets/baileys";

const LEASE_MS = 90_000;
const authDir = path.resolve(process.cwd(), ".whatsapp-auth");
const sessionId = process.env.WHATSAPP_SESSION_ID?.trim() ||
  (process.env.NODE_ENV === "production" ? "primary" : "development");

export class WhatsAppSessionError extends Error {
  constructor(public code: string, message: string) { super(message); }
}

export interface SessionDocument {
  _id: string;
  owner?: string;
  leaseUntil?: Date;
  payload?: string;
  registered?: boolean;
  requiresPairing?: boolean;
  suppressLegacyImport?: boolean;
}

// Small adapter interface keeps persistence tests independent of any live database.
export interface SessionCollection {
  findOne(filter: any): Promise<SessionDocument | null>;
  updateOne(filter: any, update: any, options?: any): Promise<{ matchedCount: number }>;
  findOneAndUpdate(filter: any, update: any, options?: any): Promise<SessionDocument | null>;
  deleteOne(filter: any): Promise<{ deletedCount: number }>;
}

export interface SessionHandle {
  state: AuthenticationState;
  persistent: boolean;
  requiresPairing: boolean;
  saveCreds(): Promise<void>;
  renew(): Promise<void>;
  markPairingRequired(): Promise<void>;
  close(): Promise<void>;
  clear(): Promise<void>;
}

function storageError() {
  return new WhatsAppSessionError("storage_unavailable", "تعذر الوصول إلى التخزين الدائم لجلسة واتساب. تحقق من اتصال MongoDB.");
}

function encryptionKey() {
  const secret = process.env.WHATSAPP_SESSION_ENCRYPTION_KEY || process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new WhatsAppSessionError("encryption_key_missing", "يلزم مفتاح تشفير ثابت لا يقل عن 32 حرفًا لحماية جلسة واتساب.");
  }
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptSession(value: unknown, key: Buffer, id: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(`qodratak-whatsapp-v1:${id}`));
  const json = JSON.stringify(value, BufferJSON.replacer);
  // Leave ample room below MongoDB's document limit; fail instead of truncating keys.
  if (Buffer.byteLength(json) > 10 * 1024 * 1024) {
    throw new WhatsAppSessionError("session_too_large", "بلغت جلسة واتساب حد التخزين الآمن؛ تواصل مع مسؤول النظام.");
  }
  const encrypted = Buffer.concat([cipher.update(json, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), encrypted.toString("base64")].join(".");
}

export function decryptSession(value: string, key: Buffer, id: string): Record<string, any> {
  try {
    const [version, iv, tag, data] = value.split(".");
    if (version !== "v1" || !iv || !tag || !data) throw new Error("invalid envelope");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"));
    decipher.setAAD(Buffer.from(`qodratak-whatsapp-v1:${id}`));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return JSON.parse(Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8"), BufferJSON.reviver);
  } catch {
    throw new WhatsAppSessionError("session_decryption_failed", "تعذر فتح الجلسة المحفوظة. أعد مفتاح التشفير الأصلي؛ لم تُحذف بيانات الربط.");
  }
}

const fileName = (type: string, id: string) => `${type}-${id}.json`.replace(/\//g, "__").replace(/:/g, "-");

export function hasRestorableWhatsAppCredentials(creds: { me?: { id?: string }; registered?: boolean } | undefined): boolean {
  // QR pairing sets me/account, but unlike link-code pairing can leave registered=false.
  return Boolean(creds?.me?.id || creds?.registered);
}

async function hasLegacyPairing(directory: string): Promise<boolean> {
  try {
    const creds = JSON.parse(await fs.readFile(path.join(directory, "creds.json"), "utf8"), BufferJSON.reviver);
    return hasRestorableWhatsAppCredentials(creds);
  } catch (error: any) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

export async function openMongoSession(
  collection: SessionCollection, key: Buffer, id: string,
  legacyDirectory?: string,
): Promise<SessionHandle> {
  const owner = crypto.randomUUID();
  // Do not race an upsert on the lease filter: an existing busy session isn't a new session.
  try {
    await collection.updateOne({ _id: id }, { $setOnInsert: { registered: false } }, { upsert: true });
  } catch (error: any) {
    if (error?.code !== 11000) throw error;
  }
  const doc = await collection.findOneAndUpdate(
    { _id: id, $or: [{ leaseUntil: { $lt: new Date() } }, { leaseUntil: { $exists: false } }] },
    { $set: { owner, leaseUntil: new Date(Date.now() + LEASE_MS) } },
    { returnDocument: "after" },
  );
  if (!doc) throw new WhatsAppSessionError("session_busy", "الجلسة تعمل على نسخة أخرى من الخادم. انتظر اكتمال التحديث ثم أعد المحاولة.");
  let records: Record<string, any> = {};
  let pending = Promise.resolve();
  let closed = false;
  const ownedFilter = () => ({ _id: id, owner, leaseUntil: { $gt: new Date() } });
  const exclusive = (operation: () => Promise<void>) => {
    const next = pending.then(operation);
    pending = next.catch(() => undefined);
    return next;
  };
  const ensureOpen = () => {
    if (closed) throw new WhatsAppSessionError("session_closed", "أُغلق اتصال الجلسة.");
  };
  const update = async (fields: Record<string, unknown>) => {
    ensureOpen();
    const result = await collection.updateOne(ownedFilter(), { $set: fields });
    if (result.matchedCount !== 1) throw new WhatsAppSessionError("session_lease_lost", "انتقلت ملكية الجلسة إلى خادم آخر؛ أوقف الاتصال لحماية الربط.");
  };
  try {
    if (doc.payload) {
      records = decryptSession(doc.payload, key, id);
    } else if (legacyDirectory && !doc.suppressLegacyImport) {
      // Additive migration: import only if no database snapshot exists; never delete the source.
      const names: string[] = await fs.readdir(legacyDirectory).catch((error) => {
        if (error.code === "ENOENT") return [];
        throw error;
      });
      if (names.includes("creds.json")) {
        for (const name of names.filter((name) => name.endsWith(".json"))) {
          records[name] = JSON.parse(await fs.readFile(path.join(legacyDirectory, name), "utf8"), BufferJSON.reviver);
        }
      }
    }
    const creds = records["creds.json"] || initAuthCreds();
    records["creds.json"] = creds;
    const persist = () => update({
      payload: encryptSession(records, key, id),
      // This metadata describes a restorable pairing, not the Baileys link-code flag alone.
      registered: hasRestorableWhatsAppCredentials(creds),
      updatedAt: new Date(),
    });
    // Persist before opening a socket: a storage outage must not silently fall back to disk.
    await persist();
    return {
      persistent: true,
      requiresPairing: Boolean(doc.requiresPairing),
      state: {
        creds,
        keys: {
          get: async (type, ids) => {
            await pending;
            ensureOpen();
            const data: Record<string, any> = {};
            for (const keyId of ids) {
              let value = records[fileName(type, keyId)];
              if (type === "app-state-sync-key" && value) value = proto.Message.AppStateSyncKeyData.fromObject(value);
              data[keyId] = value;
            }
            return data;
          },
          set: (data) => exclusive(async () => {
            ensureOpen();
            for (const [type, values] of Object.entries(data)) {
              for (const [keyId, value] of Object.entries(values || {})) {
                const name = fileName(type, keyId);
                if (value == null) delete records[name];
                else records[name] = value;
              }
            }
            await persist();
          }),
        },
      },
      saveCreds: () => exclusive(persist),
      renew: () => exclusive(() => update({ leaseUntil: new Date(Date.now() + LEASE_MS) })),
      markPairingRequired: () => exclusive(() => update({ requiresPairing: true })),
      close: async () => {
        await pending;
        closed = true;
        await collection.updateOne({ _id: id, owner }, { $unset: { owner: "", leaseUntil: "" } });
      },
      clear: async () => {
        await pending;
        const result = await collection.updateOne(ownedFilter(), {
          $set: { registered: false, requiresPairing: false, suppressLegacyImport: true, updatedAt: new Date() },
          $unset: { payload: "", owner: "", leaseUntil: "" },
        });
        if (result.matchedCount !== 1) throw new WhatsAppSessionError("session_lease_lost", "لا يمكن حذف جلسة يملكها خادم آخر.");
        closed = true;
      },
    };
  } catch (error) {
    await collection.updateOne({ _id: id, owner }, { $unset: { owner: "", leaseUntil: "" } }).catch(() => undefined);
    throw error;
  }
}

function collection(): SessionCollection {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) throw storageError();
  return mongoose.connection.db.collection("whatsapp_auth_sessions") as unknown as SessionCollection;
}

export async function mongoSessionStorageInfo(
  store: SessionCollection, key: Buffer, id: string, legacyDirectory?: string,
) {
  const doc = await store.findOne({ _id: id });
  let paired = Boolean(doc?.registered && doc?.payload);
  // Repair snapshots written with the old flag-only metadata, without replacing
  // their payload or taking ownership away from a running socket.
  if (doc?.payload && !paired && !doc.requiresPairing) {
    const records = decryptSession(doc.payload, key, id);
    paired = hasRestorableWhatsAppCredentials(records["creds.json"]);
    if (paired) {
      await store.updateOne({ _id: id, payload: doc.payload }, { $set: { registered: true } });
    }
  }
  const legacy = !doc?.payload && !doc?.suppressLegacyImport && legacyDirectory
    ? await hasLegacyPairing(legacyDirectory) : false;
  return { storage: "mongodb" as const, persistent: true, hasSavedSession: Boolean(paired || legacy), requiresPairing: Boolean(doc?.requiresPairing) };
}

export async function sessionStorageInfo() {
  if (mongoose.connection.readyState === 1) {
    return mongoSessionStorageInfo(collection(), encryptionKey(), sessionId, authDir);
  }
  if (process.env.MONGODB_URI || process.env.NODE_ENV === "production") throw storageError();
  const saved = await hasLegacyPairing(authDir);
  const revoked = await fs.access(path.join(authDir, "pairing-required")).then(() => true, () => false);
  return { storage: "local_development" as const, persistent: false, hasSavedSession: saved, requiresPairing: revoked };
}

export async function openWhatsAppSession(): Promise<SessionHandle> {
  if (mongoose.connection.readyState === 1) {
    return openMongoSession(collection(), encryptionKey(), sessionId, authDir);
  }
  if (process.env.MONGODB_URI || process.env.NODE_ENV === "production") throw storageError();
  await fs.mkdir(authDir, { recursive: true, mode: 0o700 });
  await fs.chmod(authDir, 0o700);
  const local = await useMultiFileAuthState(authDir);
  let pairingRequired = await fs.access(path.join(authDir, "pairing-required")).then(() => true, () => false);
  return {
    ...local, persistent: false,
    get requiresPairing() { return pairingRequired; },
    renew: async () => undefined,
    markPairingRequired: async () => {
      await fs.writeFile(path.join(authDir, "pairing-required"), "1", { mode: 0o600 });
      pairingRequired = true;
    },
    close: async () => undefined,
    clear: async () => { await fs.rm(authDir, { recursive: true, force: true }); },
  };
}

export async function removeLegacyWhatsAppSession() {
  // Called only after explicit, confirmed unlink; never during restart or remote logout.
  await fs.rm(authDir, { recursive: true, force: true });
}
