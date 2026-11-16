import crypto from "crypto";
import { Request, RequestHandler, Response, Router } from "express";
import mongoose from "mongoose";
import { Subscription, User, WalletTopUpPayment } from "../mongodb/models";
import {
  GeideaConfigurationError,
  GeideaRequestError,
  createGeideaSession,
  getGeideaPublicAppUrl,
  isGeideaConfigured,
  verifyGeideaCallbackPayload,
} from "../services/geideaService";
import {
  publicSubscriptionInvoice,
  publicGeideaPaymentStatus,
  reconcileGeideaSubscriptionPayment,
} from "../services/geideaPaymentService";
import { verifyInvoiceAccessToken } from "../services/invoiceAccess";
import { latestFutureSubscriptionEnd, subscriptionPeriod } from "../services/subscriptionBilling";
import { reconcileGeideaWalletTopUp } from "../services/geideaWalletTopUpService";

type Plan = {
  type: string;
  priceSar: number;
  durationDays: number;
};

type RouterOptions = {
  requireAuth: RequestHandler;
  getPlanByKey: (planKey: string) => Promise<Plan | null>;
};

async function findSessionUser(req: Request): Promise<any | null> {
  const session = (req as any).session;
  const userId = String(session?.userId || "");
  if (mongoose.Types.ObjectId.isValid(userId)) {
    const user = await User.findById(userId);
    if (user) return user;
  }
  const email = String(session?.userEmail || "").trim().toLowerCase();
  const username = String(session?.username || "").trim();
  const identityQuery = [
    ...(email ? [{ email }] : []),
    ...(username ? [{ username }] : []),
  ];
  return identityQuery.length ? User.findOne({ $or: identityQuery }) : null;
}

function paymentOwnerCandidates(userId: unknown): Array<string | number | mongoose.Types.ObjectId> {
  const value = String(userId);
  const candidates: Array<string | number | mongoose.Types.ObjectId> = [value];
  if (/^\d+$/.test(value)) candidates.push(Number(value));
  if (mongoose.Types.ObjectId.isValid(value)) {
    candidates.push(new mongoose.Types.ObjectId(value));
  }
  return candidates;
}

export function createGeideaPaymentRouter(options: RouterOptions): Router {
  const router = Router();

  router.get("/payments/geidea/invoices/:paymentId", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "private, no-store, max-age=0");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.setHeader("Referrer-Policy", "no-referrer");
    try {
      const paymentId = String(req.params.paymentId || "");
      const token = String(req.get("authorization") || "").replace(/^Bearer\s+/i, "");
      if (!mongoose.Types.ObjectId.isValid(paymentId)) {
        res.status(404).json({ error: "الفاتورة غير متاحة" });
        return;
      }
      const payment = await Subscription.findById(paymentId);
      if (!payment || !verifyInvoiceAccessToken(payment, token)) {
        res.status(404).json({ error: "الفاتورة غير متاحة" });
        return;
      }
      const isPaid = payment.paymentGateway === "geidea"
        ? payment.paymentStatus === "paid"
        : ["active", "expired"].includes(String(payment.status));
      if (!isPaid) {
        res.status(404).json({ error: "الفاتورة غير متاحة" });
        return;
      }
      const customer = payment.billingSnapshot?.name
        ? payment.billingSnapshot
        : await User.findOne({
          _id: {
            $in: paymentOwnerCandidates(payment.userId)
              .filter((candidate): candidate is string | mongoose.Types.ObjectId => typeof candidate !== "number"),
          },
        }).select("fullName username email phone whatsappPhone").lean();
      const invoice = publicSubscriptionInvoice(payment, customer);
      if (!invoice) {
        res.status(404).json({ error: "الفاتورة غير متاحة" });
        return;
      }
      res.json({ invoice });
    } catch (error) {
      req.log.error({ error }, "Could not load a shared subscription invoice");
      res.status(503).json({ error: "تعذر تحميل الفاتورة الآن" });
    }
  });

  router.post("/subscription/geidea/sessions", options.requireAuth, async (req: Request, res: Response) => {
    try {
      const planKey = String(req.body?.planKey || "");
      if (!["pro", "proLifePlus"].includes(planKey)) {
        res.status(400).json({ error: "الخطة المطلوبة غير متاحة" });
        return;
      }
      if (!isGeideaConfigured()) {
        res.status(503).json({ error: "إعدادات بوابة الدفع غير مكتملة" });
        return;
      }

      const plan = await options.getPlanByKey(planKey);
      const amount = Number(plan?.priceSar);
      const durationDays = Number(plan?.durationDays);
      if (!plan || !Number.isFinite(amount) || amount <= 0 || !Number.isFinite(durationDays) || durationDays < 1) {
        res.status(400).json({ error: "تعذر التحقق من سعر الخطة" });
        return;
      }
      const user = await findSessionUser(req);
      if (!user) {
        res.status(404).json({ error: "تعذر العثور على حسابك في قاعدة البيانات" });
        return;
      }

      const now = new Date();
      const activeSubscription = await Subscription.findOne({
        userId: { $in: paymentOwnerCandidates(user._id) },
        status: "active",
        endDate: { $gt: now },
      }).sort({ endDate: -1 });
       const existingEndDate = activeSubscription?.endDate || latestFutureSubscriptionEnd(
         now, user.subscription?.endDate, (user as any).subscriptionExpiry,
       );
       const { startDate, endDate } = subscriptionPeriod(now, durationDays, existingEndDate);
      const merchantReferenceId = crypto.randomUUID();
      const payment = new Subscription({
        userId: user._id,
        type: plan.type,
        status: "pending",
        startDate,
        endDate,
        autoRenew: false,
        paymentMethod: "geidea",
        paymentGateway: "geidea",
        paymentStatus: "session_created",
        planKey,
        durationDays,
        currency: "SAR",
        providerMerchantReferenceId: merchantReferenceId,
        price: amount,
      } as any);
      await payment.save();

      try {
        const publicAppUrl = getGeideaPublicAppUrl();
        const checkout = await createGeideaSession({
          amount,
          merchantReferenceId,
          callbackUrl: `${publicAppUrl}/api/payments/geidea/callback`,
          returnUrl: `${publicAppUrl}/payment/geidea/return?paymentId=${encodeURIComponent(String(payment._id))}&popup=1`,
          customer: {
            email: user.email || undefined,
            phoneNumber: user.whatsappPhone || user.phone || undefined,
            firstName: String(user.fullName || user.username || "").trim().split(/\s+/)[0] || undefined,
            lastName: String(user.fullName || "").trim().split(/\s+/).slice(1).join(" ") || undefined,
          },
        });
        await Subscription.updateOne(
          { _id: payment._id, paymentStatus: "session_created" },
          { $set: { providerSessionId: checkout.sessionId, updatedAt: new Date() } },
        );
        res.status(201).json({
          paymentId: String(payment._id),
          sessionId: checkout.sessionId,
          checkoutUrl: checkout.checkoutUrl,
        });
      } catch (error) {
        await Subscription.updateOne(
          { _id: payment._id, paymentStatus: "session_created" },
          {
            $set: {
              paymentStatus: "failed",
              status: "cancelled",
              providerStatus: "session_creation_failed",
              updatedAt: new Date(),
            },
          },
        );
        if (error instanceof GeideaConfigurationError) {
          req.log.warn({ error: error.message }, "Geidea configuration is incomplete");
          res.status(503).json({ error: "إعدادات بوابة الدفع غير مكتملة" });
          return;
        }
        if (
          error instanceof GeideaRequestError &&
          error.responseCode === "110" &&
          error.detailedResponseCode === "080"
        ) {
          req.log.warn(
            {
              responseCode: error.responseCode,
              detailedResponseCode: error.detailedResponseCode,
              responseMessage: error.responseMessage,
              detailedResponseMessage: error.detailedResponseMessage,
            },
            "Geidea returned an HPP integration error",
          );
          res.status(503).json({
            error: "الدفع الإلكتروني غير متاح حاليًا. يرجى المحاولة لاحقًا أو التواصل مع الدعم.",
          });
          return;
        }
        req.log.error(
          {
            statusCode: error instanceof GeideaRequestError ? error.statusCode : undefined,
            responseCode: error instanceof GeideaRequestError ? error.responseCode : undefined,
            detailedResponseCode: error instanceof GeideaRequestError ? error.detailedResponseCode : undefined,
            responseMessage: error instanceof GeideaRequestError ? error.responseMessage : undefined,
            detailedResponseMessage: error instanceof GeideaRequestError ? error.detailedResponseMessage : undefined,
          },
          "Geidea could not create a checkout session",
        );
        res.status(502).json({ error: "تعذر إنشاء جلسة الدفع لدى Geidea" });
      }
    } catch (error) {
      req.log.error({ error }, "Could not start Geidea checkout");
      res.status(500).json({ error: "تعذر بدء عملية الدفع" });
    }
  });

  router.get(
    "/subscription/geidea/payments/:paymentId",
    options.requireAuth,
    async (req: Request, res: Response) => {
      try {
        const paymentId = String(req.params.paymentId || "");
        if (!mongoose.Types.ObjectId.isValid(paymentId)) {
          res.status(404).json({ error: "عملية الدفع غير موجودة" });
          return;
        }
        const user = await findSessionUser(req);
        if (!user) {
          res.status(401).json({ error: "يجب تسجيل الدخول أولاً" });
          return;
        }
        const payment = await Subscription.findOne({
          _id: paymentId,
          userId: { $in: paymentOwnerCandidates(user._id) },
          paymentGateway: "geidea",
        });
        if (!payment) {
          res.status(404).json({ error: "عملية الدفع غير موجودة" });
          return;
        }

        const reconciled = await reconcileGeideaSubscriptionPayment(paymentId);
        if (!reconciled) {
          res.status(404).json({ error: "عملية الدفع غير موجودة" });
          return;
        }
        res.json(publicGeideaPaymentStatus(reconciled, user));
      } catch (error) {
        req.log.error({ error }, "Could not verify Geidea payment status");
        res.status(503).json({ error: "تعذر التحقق من حالة الدفع الآن" });
      }
    },
  );

  router.post("/wallet/geidea/sessions", options.requireAuth, async (req: Request, res: Response) => {
    try {
      if (!isGeideaConfigured()) {
        res.status(503).json({ error: "إعدادات بوابة الدفع غير مكتملة" });
        return;
      }
      const user = await findSessionUser(req);
      if (!user) {
        res.status(401).json({ error: "يجب تسجيل الدخول أولاً" });
        return;
      }
      const amount = Number(req.body?.amount);
      const requestKey = String(req.body?.requestKey || "");
      if (!Number.isFinite(amount) || amount < 1 || amount > 5000 || Math.round(amount * 100) !== amount * 100) {
        res.status(400).json({ error: "أدخل مبلغ شحن من ريال واحد إلى 5000 ريال" });
        return;
      }
      if (!/^[a-f\d-]{36}$/i.test(requestKey)) {
        res.status(400).json({ error: "مفتاح طلب الشحن غير صالح" });
        return;
      }

      const payment = await WalletTopUpPayment.findOne({ userId: String(user._id), requestKey });
      if (payment?.paymentStatus === "paid") {
        res.status(409).json({ error: "تم تأكيد هذا الشحن وإضافة رصيده إلى محفظتك بالفعل." });
        return;
      }
      if (payment && payment.paymentStatus === "failed") {
        res.status(409).json({ error: "انتهت محاولة الشحن السابقة؛ ابدأ محاولة جديدة من المحفظة." });
        return;
      }
      if (payment?.providerSessionId) {
        res.json({
          paymentId: String(payment._id),
          sessionId: payment.providerSessionId,
          checkoutUrl: `https://www.ksamerchant.geidea.net/hpp/checkout/?${encodeURIComponent(payment.providerSessionId)}`,
          amount: payment.amount,
        });
        return;
      }
      if (payment) {
        res.status(409).json({ error: "طلب الشحن قيد التحقق؛ أعد فتحه من المحفظة بدل إنشاء دفع جديد." });
        return;
      }
      const newPayment = await WalletTopUpPayment.create({
        requestKey,
        userId: String(user._id),
        amount,
        currency: "SAR",
        status: "pending",
        paymentStatus: "session_created",
        providerMerchantReferenceId: crypto.randomUUID(),
      });

      try {
        const publicAppUrl = getGeideaPublicAppUrl();
        const checkout = await createGeideaSession({
          amount,
          merchantReferenceId: newPayment.providerMerchantReferenceId,
          callbackUrl: `${publicAppUrl}/api/payments/geidea/callback`,
          returnUrl: `${publicAppUrl}/payment/geidea/return?paymentId=${encodeURIComponent(String(newPayment._id))}&kind=wallet_topup&popup=1`,
          customer: {
            email: user.email || undefined,
            phoneNumber: user.whatsappPhone || user.phone || undefined,
            firstName: String(user.fullName || user.username || "").trim().split(/\s+/)[0] || undefined,
            lastName: String(user.fullName || "").trim().split(/\s+/).slice(1).join(" ") || undefined,
          },
        });
        newPayment.providerSessionId = checkout.sessionId;
        newPayment.updatedAt = new Date();
        await newPayment.save();
        res.status(201).json({
          paymentId: String(newPayment._id),
          sessionId: checkout.sessionId,
          checkoutUrl: checkout.checkoutUrl,
          amount: newPayment.amount,
        });
      } catch (error) {
        const providerStatusCode = error instanceof GeideaRequestError ? error.statusCode : undefined;
        const explicitProviderRejection =
          error instanceof GeideaConfigurationError ||
          (providerStatusCode !== undefined && providerStatusCode >= 400 && providerStatusCode < 500);
        await WalletTopUpPayment.updateOne(
          { _id: newPayment._id, paymentStatus: "session_created" },
          {
            $set: {
              status: explicitProviderRejection ? "failed" : "pending",
              paymentStatus: explicitProviderRejection ? "failed" : "pending",
              providerStatus: explicitProviderRejection
                ? "session_creation_rejected"
                : "session_creation_unknown",
              providerNextCheckAt: explicitProviderRejection ? undefined : new Date(Date.now() + 15_000),
              updatedAt: new Date(),
            },
          },
        );
        if (error instanceof GeideaConfigurationError) {
          req.log.warn({ error: error.message }, "Geidea wallet top-up configuration is incomplete");
          res.status(503).json({ error: "إعدادات بوابة الدفع غير مكتملة" });
          return;
        }
        if (
          error instanceof GeideaRequestError &&
          error.responseCode === "110" &&
          error.detailedResponseCode === "080"
        ) {
          res.status(503).json({
            error: "الدفع الإلكتروني غير متاح حاليًا. يرجى المحاولة لاحقًا أو التواصل مع الدعم.",
          });
          return;
        }
        req.log.error({ error }, "Geidea could not create a wallet top-up session");
        res.status(502).json({ error: "تعذر إنشاء جلسة شحن المحفظة لدى Geidea" });
      }
    } catch (error: any) {
      if (error?.code === 11000) {
        res.status(409).json({ error: "طلب الشحن موجود بالفعل؛ حدّث المحفظة قبل المحاولة مجددًا." });
        return;
      }
      req.log.error({ error }, "Could not start wallet top-up checkout");
      res.status(500).json({ error: "تعذر بدء شحن المحفظة" });
    }
  });

  router.get(
    "/wallet/geidea/payments/:paymentId",
    options.requireAuth,
    async (req: Request, res: Response) => {
      try {
        const paymentId = String(req.params.paymentId || "");
        if (!mongoose.Types.ObjectId.isValid(paymentId)) {
          res.status(404).json({ error: "عملية الشحن غير موجودة" });
          return;
        }
        const user = await findSessionUser(req);
        if (!user) {
          res.status(401).json({ error: "يجب تسجيل الدخول أولاً" });
          return;
        }
        const payment = await WalletTopUpPayment.findOne({
          _id: paymentId,
          userId: String(user._id),
        });
        if (!payment) {
          res.status(404).json({ error: "عملية الشحن غير موجودة" });
          return;
        }
        const reconciled = await reconcileGeideaWalletTopUp(paymentId);
        if (!reconciled) {
          res.status(404).json({ error: "عملية الشحن غير موجودة" });
          return;
        }
        res.json({
          paymentId: String(reconciled._id),
          status: reconciled.paymentStatus || "pending",
          plan: "شحن المحفظة",
          amount: Number(reconciled.amount),
          currency: String(reconciled.currency || "SAR"),
          providerOrderId: reconciled.providerOrderId || null,
          paidAt: reconciled.paidAt ? new Date(reconciled.paidAt).toISOString() : null,
        });
      } catch (error) {
        req.log.error({ error }, "Could not verify Geidea wallet top-up status");
        res.status(503).json({ error: "تعذر التحقق من حالة الشحن الآن" });
      }
    },
  );

  router.post("/payments/geidea/callback", async (req: Request, res: Response) => {
    try {
      if (!isGeideaConfigured()) {
        res.status(503).json({ error: "Geidea is not configured" });
        return;
      }
      const payload =
        req.body && typeof req.body === "object"
          ? (req.body as Record<string, unknown>)
          : {};
      const value = (names: string[]) => {
        const entry = Object.entries(payload).find(([key]) =>
          names.some((name) => name.toLowerCase() === key.toLowerCase()),
        );
        return entry?.[1];
      };
      const merchantReferenceId = String(value(["merchantReferenceId", "merchantReference"]) || "");
      const orderId = String(value(["orderId"]) || "");
      const amount = Number(value(["amount", "orderAmount"]));
      const currency = String(value(["currency", "orderCurrency"]) || "");
      const status = String(value(["status"]) || "");
      const timestamp = String(value(["timestamp", "timeStamp"]) || "");
      const signature = String(value(["signature"]) || "");

      if (!merchantReferenceId || !orderId || !Number.isFinite(amount) || !currency || !status || !timestamp || !signature) {
        res.status(400).json({ error: "بيانات إشعار الدفع غير مكتملة" });
        return;
      }
      if (!verifyGeideaCallbackPayload({
        amount,
        currency,
        orderId,
        status,
        merchantReferenceId,
        timestamp,
        signature,
      })) {
        req.log.warn("Rejected Geidea callback with an invalid signature");
        res.status(401).json({ error: "توقيع إشعار الدفع غير صالح" });
        return;
      }

      const payment = await Subscription.findOne({
        paymentGateway: "geidea",
        providerMerchantReferenceId: merchantReferenceId,
      });
      if (!payment) {
        const walletTopUp = await WalletTopUpPayment.findOne({
          providerMerchantReferenceId: merchantReferenceId,
        });
        if (!walletTopUp) {
          res.status(404).json({ error: "عملية الدفع غير معروفة" });
          return;
        }
        if (
          Number(walletTopUp.amount).toFixed(2) !== amount.toFixed(2) ||
          currency.toUpperCase() !== String(walletTopUp.currency || "SAR").toUpperCase()
        ) {
          req.log.warn({ paymentId: String(walletTopUp._id) }, "Rejected a Geidea wallet callback with mismatched amount or currency");
          res.status(400).json({ error: "مبلغ أو عملة إشعار الدفع لا تطابق عملية الشحن" });
          return;
        }
        const reconciledTopUp = await reconcileGeideaWalletTopUp(String(walletTopUp._id), { alreadyClaimed: true });
        if (!reconciledTopUp) {
          res.status(404).json({ error: "عملية الدفع غير معروفة" });
          return;
        }
        res.json({ received: true, status: reconciledTopUp.paymentStatus || "pending" });
        return;
      }
      // A verified webhook must recheck the provider immediately, including after a UI timeout.
      const reconciled = await reconcileGeideaSubscriptionPayment(String(payment._id), { alreadyClaimed: true });
      if (!reconciled) {
        res.status(404).json({ error: "عملية الدفع غير معروفة" });
        return;
      }
      res.json({ received: true, status: reconciled.paymentStatus || "pending" });
    } catch (error) {
      req.log.error({ error }, "Could not reconcile Geidea callback");
      res.status(503).json({ error: "تعذر التحقق من إشعار الدفع" });
    }
  });

  return router;
}
