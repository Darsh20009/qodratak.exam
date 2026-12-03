import type { ConnectionState, WASocket } from "@whiskeysockets/baileys";
import { hasRestorableWhatsAppCredentials, WhatsAppSessionError, type SessionHandle } from "./whatsappSessionStore";

export type WhatsAppConnectionState =
  | "disconnected" | "connecting" | "waiting_for_qr" | "connected"
  | "reconnecting" | "qr_expired" | "pairing_required" | "error";

export interface WhatsAppStatus {
  state: WhatsAppConnectionState;
  phone: string | null;
  qrDataUrl: string | null;
  qrExpiresAt: string | null;
  retryAt: string | null;
  errorCode: string | null;
  updatedAt: string;
  message: string;
}

export interface ConnectionDependencies {
  openSession(): Promise<SessionHandle>;
  makeSocket(session: SessionHandle): WASocket;
  renderQr(qr: string): Promise<string>;
  removeLegacy(): Promise<void>;
  onMessages(socket: WASocket): void;
  report(code: string): void;
  retryBaseMs?: number;
  qrLifetimeMs?: number;
  leaseIntervalMs?: number;
}

// Commands and socket events share one queue. Old socket callbacks can never
// mutate the next connection, and callers cannot start two sockets while QR is pending.
export class WhatsAppConnection {
  private socket: WASocket | null = null;
  private session: SessionHandle | null = null;
  private work = Promise.resolve();
  private generation = 0;
  private qrVersion = 0;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private qrTimer: ReturnType<typeof setTimeout> | null = null;
  private leaseTimer: ReturnType<typeof setInterval> | null = null;
  private attempts = 0;
  private stopped = false;
  private status: WhatsAppStatus = {
    state: "disconnected", phone: null, qrDataUrl: null,
    qrExpiresAt: null, retryAt: null, errorCode: null,
    updatedAt: new Date().toISOString(), message: "واتساب غير مرتبط",
  };

  constructor(private deps: ConnectionDependencies) {}

  getSocket() { return this.status.state === "connected" ? this.socket : null; }
  getStatus() { return { ...this.status }; }

  async restore(info: { hasSavedSession: boolean; requiresPairing: boolean }) {
    if (info.hasSavedSession && !info.requiresPairing) return this.connect();
    return this.getStatus();
  }

  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.work.then(fn);
    this.work = next.then(() => undefined, () => undefined);
    return next;
  }

  private set(update: Partial<WhatsAppStatus>) {
    this.status = { ...this.status, ...update, updatedAt: new Date().toISOString() };
  }

  private clearTimers() {
    if (this.retry) clearTimeout(this.retry);
    if (this.qrTimer) clearTimeout(this.qrTimer);
    if (this.leaseTimer) clearInterval(this.leaseTimer);
    this.retry = this.qrTimer = this.leaseTimer = null;
  }

  private async detach() {
    this.generation++;
    this.qrVersion++;
    this.clearTimers();
    const socket = this.socket;
    const session = this.session;
    this.socket = null;
    this.session = null;
    // Invalidate callbacks before ending the transport. Never log out on restart.
    try { socket?.end(undefined); } catch { /* already closed */ }
    await session?.close();
  }

  private async fail(error: unknown) {
    const code = error instanceof WhatsAppSessionError ? error.code : "connection_failed";
    const message = error instanceof WhatsAppSessionError
      ? error.message : "تعذر الاتصال بواتساب. تحقق من الشبكة ثم أعد المحاولة؛ لم تُحذف الجلسة.";
    await this.detach().catch(() => undefined);
    this.set({ state: "error", errorCode: code, message, qrDataUrl: null, qrExpiresAt: null, retryAt: null });
    this.deps.report(code); // Never log a raw Baileys error, QR, or credentials.
  }

  private scheduleRetry() {
    if (this.stopped || this.retry) return;
    const delay = Math.min(60_000, (this.deps.retryBaseMs ?? 2_000) * 2 ** Math.min(this.attempts++, 5));
    this.set({ state: "reconnecting", retryAt: new Date(Date.now() + delay).toISOString(), message: "انقطع الاتصال؛ ستتم استعادة الجلسة تلقائيًا دون حذفها." });
    this.retry = setTimeout(() => {
      this.retry = null;
      void this.connect().catch(() => undefined);
    }, delay);
    this.retry.unref?.();
  }

  connect() {
    return this.serial(async () => {
      if (this.socket && ["connected", "connecting", "waiting_for_qr"].includes(this.status.state)) return this.getStatus();
      this.stopped = false;
      await this.detach();
      this.set({ state: "connecting", qrDataUrl: null, qrExpiresAt: null, retryAt: null, errorCode: null, message: "جارٍ استعادة الجلسة أو إنشاء رمز ربط" });
      try {
        const session = await this.deps.openSession();
        this.session = session;
        if (session.requiresPairing) {
          await this.detach();
          this.set({ state: "pairing_required", errorCode: "pairing_required", phone: null, message: "ألغى واتساب صلاحية الربط. البيانات محفوظة؛ استخدم فك الربط المؤكد ثم أنشئ QR جديدًا." });
          return this.getStatus();
        }
        const socket = this.deps.makeSocket(session);
        this.socket = socket;
        const generation = this.generation;
        const active = () => this.socket === socket && this.generation === generation;
        socket.ev.on("creds.update", () => {
          void this.serial(async () => {
            if (!active()) return;
            try { await session.saveCreds(); } catch (error) { await this.fail(error); }
          });
        });
        socket.ev.on("connection.update", (update) => {
          const qrVersion = ++this.qrVersion;
          void this.serial(async () => {
            if (!active()) return;
            try { await this.update(socket, update, active, qrVersion); }
            catch (error) { await this.fail(error); }
          });
        });
        this.deps.onMessages(socket);
        this.leaseTimer = setInterval(() => {
          void this.serial(async () => {
            if (!active()) return;
            try { await session.renew(); } catch (error) { await this.fail(error); }
          });
        }, this.deps.leaseIntervalMs ?? 20_000);
        this.leaseTimer.unref?.();
      } catch (error) {
        await this.fail(error);
        if (error instanceof WhatsAppSessionError && error.code === "session_busy") this.scheduleRetry();
        throw error;
      }
      return this.getStatus();
    });
  }

  private async update(socket: WASocket, update: Partial<ConnectionState>, active: () => boolean, qrVersion: number) {
    if (update.connection === "close") {
      const code = Number((update.lastDisconnect?.error as any)?.output?.statusCode || 0);
      const revoked = code === 401 || code === 403 || code === 500;
      const exhaustedQr = !hasRestorableWhatsAppCredentials(this.session?.state.creds) && code === 408;
      if (revoked) await this.session?.markPairingRequired();
      await this.detach();
      this.set({ qrDataUrl: null, qrExpiresAt: null, retryAt: null, errorCode: code ? `wa_${code}` : null });
      if (revoked) {
        this.set({ state: "pairing_required", phone: null, message: "انتهت صلاحية الربط من واتساب. لم نحذف الجلسة؛ أكّد فك الربط لإنشاء جلسة جديدة." });
      } else if (exhaustedQr) {
        this.set({ state: "qr_expired", message: "انتهت مهلة مسح رمز QR. اضغط تجديد الرمز للمحاولة من جديد." });
      } else if (code === 440) {
        this.set({ state: "error", errorCode: "connection_replaced", message: "استُخدمت الجلسة على خادم آخر. أوقف النسخة الأخرى ثم أعد الاتصال؛ بيانات الربط محفوظة." });
      } else if (!this.stopped) {
        this.scheduleRetry();
      }
      return;
    }
    if (update.connection === "open") {
      if (this.qrTimer) clearTimeout(this.qrTimer);
      this.qrTimer = null;
      await this.session?.saveCreds();
      this.attempts = 0;
      const digits = socket.user?.id?.split(":")[0]?.split("@")[0]?.replace(/\D/g, "");
      this.set({ state: "connected", phone: digits ? `+${digits}` : null, qrDataUrl: null, qrExpiresAt: null, retryAt: null, errorCode: null, message: "واتساب متصل؛ الجلسة محفوظة ومستقلة عن ملفات تحديث التطبيق." });
      return;
    }
    if (update.qr) {
      const qrDataUrl = await this.deps.renderQr(update.qr);
      if (!active() || qrVersion !== this.qrVersion) return;
      if (this.qrTimer) clearTimeout(this.qrTimer);
      const lifetime = this.deps.qrLifetimeMs ?? 60_000;
      this.set({ state: "waiting_for_qr", qrDataUrl, qrExpiresAt: new Date(Date.now() + lifetime).toISOString(), retryAt: null, errorCode: null, message: "امسح QR من الأجهزة المرتبطة في واتساب؛ يتجدد تلقائيًا." });
      this.qrTimer = setTimeout(() => {
        void this.serial(async () => {
          if (!active() || this.status.qrDataUrl !== qrDataUrl) return;
          this.set({ state: "qr_expired", qrDataUrl: null, qrExpiresAt: null, message: "انتهت صلاحية QR؛ انتظر الرمز التالي أو اضغط تجديد الرمز." });
        });
      }, lifetime);
      this.qrTimer.unref?.();
    }
  }

  disconnect(clearSession = false) {
    return this.serial(async () => {
      this.stopped = true;
      this.clearTimers();
      try {
      if (clearSession) {
        // A lease is also required for deletion: one server cannot erase another's live session.
        const session = this.session || await this.deps.openSession();
        this.session = session;
        const socket = this.socket;
        this.generation++;
        this.qrVersion++;
        this.socket = null;
        try { await socket?.logout(); } catch { /* remote revocation is best effort */ }
        try { socket?.end(undefined); } catch { /* already closed */ }
        await session.clear();
        this.session = null;
        await this.deps.removeLegacy();
      } else {
        await this.detach();
      }
      this.set({ state: "disconnected", phone: clearSession ? null : this.status.phone, qrDataUrl: null, qrExpiresAt: null, retryAt: null, errorCode: null, message: clearSession ? "تم فك الربط وحذف الجلسة بطلبك. يمكنك الآن إنشاء QR جديد." : "تم إيقاف الاتصال مؤقتًا مع الاحتفاظ ببيانات الربط." });
      return this.getStatus();
      } catch (error) {
        await this.fail(error);
        throw error;
      }
    });
  }
}
