import crypto from "crypto";
import makeWASocket from "@whiskeysockets/baileys";
import QRCode from "qrcode";
import { EventEmitter } from "events";
import { logger } from "../lib/logger";
import { WhatsAppConnection } from "./whatsappConnection";
import { openWhatsAppSession, removeLegacyWhatsAppSession, sessionStorageInfo, WhatsAppSessionError } from "./whatsappSessionStore";
export type { WhatsAppConnectionState } from "./whatsappConnection";

export interface WhatsAppMessageEvent {
  messageId: string;
  phone: string;
  senderName: string;
  content: string;
  direction: "inbound" | "outbound";
  createdAt: string;
}

export type WhatsAppOutboundKind =
  | "otp"
  | "customer_security"
  | "customer_purchase"
  | "customer_booking"
  | "customer_exam_result"
  | "admin_new_student"
  | "admin_subscription"
  | "admin_daily_report"
  | "admin_email"
  | "admin_technical_error"
  | "admin_support_ticket"
  | "institution_welcome"
  | "institution_contract"
  | "admin_question_feedback"
  | "admin_test_invoice"
  | "admin_monthly_report"
  | "customer_reward";

const outboundPriorities: Record<WhatsAppOutboundKind, number> = {
  otp: 0,
  customer_security: 0,
  customer_purchase: 1,
  customer_booking: 1,
  customer_exam_result: 1,
  admin_new_student: 2,
  admin_subscription: 2,
  admin_daily_report: 3,
  admin_email: 2,
  admin_technical_error: 0,
  admin_support_ticket: 1,
  institution_welcome: 1,
  institution_contract: 1,
  admin_question_feedback: 2,
  admin_test_invoice: 2,
  admin_monthly_report: 3,
  customer_reward: 1,
};

const messageEvents = new EventEmitter();
const recentMessages: WhatsAppMessageEvent[] = [];
const outboundQueue: Array<{
  phone: string;
  text: string;
  kind: WhatsAppOutboundKind;
  sequence: number;
  resolve: () => void;
  reject: (error: Error) => void;
}> = [];
let processingOutboundQueue = false;
let lastOutboundSentAt = 0;
let outboundSequence = 0;
const outboundMessageDelayMs = Math.max(
  3_000,
  Number(process.env.WHATSAPP_MESSAGE_DELAY_MS || 3_000),
);
const qiroxApiBaseUrl = (process.env.QIROX_API_BASE_URL || "").replace(/\/+$/, "");
const qiroxProjectId = (process.env.QIROX_PROJECT_ID || "").trim();
const qiroxProjectApiKey = (process.env.QIROX_PROJECT_API_KEY || "").trim();

export async function getWhatsAppStatus() {
  const status = connection.getStatus();
  try {
    const info = await sessionStorageInfo();
    if (info.requiresPairing && status.state === "disconnected") {
      return { ...status, ...info, state: "pairing_required" as const, errorCode: "pairing_required", message: "يتطلب واتساب ربطًا جديدًا. البيانات محفوظة؛ أكّد فك الربط أولًا." };
    }
    return { ...status, ...info };
  } catch {
    return { ...status, state: "error" as const, errorCode: "storage_unavailable", message: "تعذر قراءة التخزين الدائم للجلسة؛ تحقق من MongoDB قبل إعادة الربط.", storage: "unavailable" as const, persistent: false, hasSavedSession: false };
  }
}

export function onWhatsAppMessage(listener: (message: WhatsAppMessageEvent) => void) {
  messageEvents.on("message", listener);
  return () => messageEvents.off("message", listener);
}

export function getRecentWhatsAppMessages(phone?: string) {
  return recentMessages
    .filter((message) => !phone || message.phone === phone)
    .slice(-300);
}

function recordMessage(message: WhatsAppMessageEvent) {
  if (recentMessages.some((existing) => existing.messageId === message.messageId)) return;
  // The document bearer link must not become readable through the general message feed.
  const safeMessage = Object.fromEntries(Object.entries(message).map(([key, value]) => [
    key, typeof value === "string"
      ? value.replace(/(\/institution-contract#token=)[A-Za-z0-9_-]+/g, "$1[محجوب]")
      : value,
  ])) as WhatsAppMessageEvent;
  recentMessages.push(safeMessage);
  if (recentMessages.length > 2000) recentMessages.splice(0, recentMessages.length - 2000);
  messageEvents.emit("message", safeMessage);
}

function hasQiroxFallback() {
  return Boolean(qiroxApiBaseUrl && qiroxProjectId && qiroxProjectApiKey);
}

function qiroxRecipientPhone(digits: string) {
  if (digits.startsWith("00")) return `+${digits.slice(2)}`;
  if (digits.startsWith("05") && digits.length === 10) return `+966${digits.slice(1)}`;
  if (digits.startsWith("5") && digits.length === 9) return `+966${digits}`;
  return `+${digits}`;
}

async function sendViaQirox(phone: string, text: string) {
  if (!hasQiroxFallback()) throw new Error("WHATSAPP_NOT_CONNECTED");

  const response = await fetch(
    `${qiroxApiBaseUrl}/projects/${encodeURIComponent(qiroxProjectId)}/whatsapp`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${qiroxProjectApiKey}`,
        "Content-Type": "application/json",
        "Idempotency-Key": `qodratak-${crypto.randomUUID()}`,
      },
      body: JSON.stringify({
        recipient: { phone: qiroxRecipientPhone(phone) },
        message: text,
      }),
      signal: AbortSignal.timeout(20_000),
    },
  );

  if (!response.ok) {
    throw new Error(`QIROX_WHATSAPP_SEND_FAILED_${response.status}`);
  }

  let responseBody: any = null;
  try {
    responseBody = await response.json();
  } catch {
    // A successful provider response may have no JSON body.
  }

  return String(
    responseBody?.id ||
      responseBody?.messageId ||
      responseBody?.data?.id ||
      `qirox-${crypto.randomUUID()}`,
  );
}

const connection = new WhatsAppConnection({
  openSession: openWhatsAppSession,
  removeLegacy: removeLegacyWhatsAppSession,
  makeSocket: (session) => makeWASocket({
    auth: session.state,
    // Baileys defaults can log cryptographic/pairing data. Only our sanitized status is logged.
    logger: logger.child({ component: "whatsapp-transport" }, { level: "silent" }),
    printQRInTerminal: false,
    syncFullHistory: false,
    markOnlineOnConnect: false,
    generateHighQualityLinkPreview: false,
    qrTimeout: 60_000,
    connectTimeoutMs: 30_000,
  }),
  renderQr: (qr) => QRCode.toDataURL(qr, { width: 360, margin: 4, errorCorrectionLevel: "M" }),
  report: (code) => logger.warn({ code }, "WhatsApp connection needs attention"),
  onMessages: (nextSocket) => {
    nextSocket.ev.on("messages.upsert", ({ messages }) => {
      if (connection.getSocket() !== nextSocket) return;
      for (const message of messages as any[]) {
        if (message.key?.fromMe) continue;
        const remoteJid = String(message.key?.remoteJid || "");
        if (!remoteJid.endsWith("@s.whatsapp.net")) continue;
        const content =
          message.message?.conversation ||
          message.message?.extendedTextMessage?.text ||
          message.message?.imageMessage?.caption ||
          message.message?.videoMessage?.caption;
        if (!content?.trim()) continue;
        recordMessage({
          messageId: String(message.key?.id || `in-${Date.now()}-${remoteJid}`),
          phone: remoteJid.split("@")[0],
          senderName: String(message.pushName || remoteJid.split("@")[0]),
          content: String(content).trim(),
          direction: "inbound",
          createdAt: new Date().toISOString(),
        });
      }
    });
  },
});

export async function connectWhatsApp() {
  await connection.connect();
  return getWhatsAppStatus();
}

export async function disconnectWhatsApp(clearSession = false) {
  await connection.disconnect(clearSession);
  return getWhatsAppStatus();
}

function wait(milliseconds: number) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function processOutboundQueue() {
  if (processingOutboundQueue) return;
  processingOutboundQueue = true;

  while (outboundQueue.length > 0) {
    outboundQueue.sort((left, right) => {
      const priorityDifference =
        outboundPriorities[left.kind] - outboundPriorities[right.kind];
      return priorityDifference || left.sequence - right.sequence;
    });
    const job = outboundQueue.shift()!;
    try {
      if (!connection.getSocket()) {
        const remainingDelay =
          outboundMessageDelayMs - (Date.now() - lastOutboundSentAt);
        if (remainingDelay > 0) await wait(remainingDelay);

        const qiroxMessageId = await sendViaQirox(job.phone, job.text);
        lastOutboundSentAt = Date.now();
        recordMessage({
          messageId: qiroxMessageId,
          phone: job.phone.replace(/\D/g, ""),
          senderName: "منصة قدراتك (QIROX)",
          content: job.text,
          direction: "outbound",
          createdAt: new Date().toISOString(),
        });
        job.resolve();
        continue;
      }

      const remainingDelay =
        outboundMessageDelayMs - (Date.now() - lastOutboundSentAt);
      if (remainingDelay > 0) await wait(remainingDelay);

      const digits = job.phone.replace(/\D/g, "");
      if (!digits) throw new Error("INVALID_PHONE");
      const socket = connection.getSocket();
      if (!socket) throw new Error("WHATSAPP_NOT_CONNECTED");
      const sent = await socket.sendMessage(`${digits}@s.whatsapp.net`, {
        text: job.text,
      });
      lastOutboundSentAt = Date.now();
      recordMessage({
        messageId: String(sent?.key?.id || `out-${Date.now()}-${digits}`),
        phone: digits,
        senderName: "منصة قدراتك",
        content: job.text,
        direction: "outbound",
        createdAt: new Date().toISOString(),
      });
      job.resolve();
    } catch (error) {
      job.reject(error instanceof Error ? error : new Error(String(error)));
    }
  }

  processingOutboundQueue = false;
}

export function sendWhatsAppText(
  phone: string,
  text: string,
  kind?: WhatsAppOutboundKind,
) {
  const digits = phone.replace(/\D/g, "");
  if (!digits) throw new Error("INVALID_PHONE");
  if (!text.trim()) throw new Error("EMPTY_MESSAGE");
  if (!kind || !(kind in outboundPriorities)) {
    throw new Error("WHATSAPP_MESSAGE_TYPE_DISABLED");
  }
  if (outboundQueue.length >= 1_000) throw new Error("WHATSAPP_QUEUE_FULL");

  return new Promise<void>((resolve, reject) => {
    outboundQueue.push({
      phone: digits,
      text: text.trim(),
      kind,
      sequence: outboundSequence++,
      resolve,
      reject,
    });
    void processOutboundQueue();
  });
}

export async function restoreWhatsAppSession() {
  try {
    const info = await sessionStorageInfo();
    if (info.hasSavedSession && !info.requiresPairing) await connectWhatsApp();
  } catch {
    logger.warn({ code: "session_restore_failed" }, "Could not restore WhatsApp; saved credentials were retained");
  }
}

export function whatsAppErrorResponse(error: unknown) {
  return error instanceof WhatsAppSessionError
    ? { error: error.message, code: error.code }
    : { error: "تعذر الاتصال بواتساب. تحقق من الشبكة ثم حاول مجددًا؛ الجلسة محفوظة.", code: "connection_failed" };
}