import mongoose from "mongoose";
import {
  Subscription,
  User,
  Wallet,
  WalletGiftPurchase,
  WalletTransaction,
  type ISubscription,
} from "../mongodb/models";
import { authPhoneLookupVariants } from "./authPhoneLookup";
import { latestFutureSubscriptionEnd, subscriptionPeriod } from "./subscriptionBilling";

export type GiftPlan = {
  key: string;
  type: string;
  priceSar: number;
  durationDays: number;
};

export class WalletGiftError extends Error {
  code: string;
  balance?: number;
  required?: number;
  shortfall?: number;

  constructor(
    code: string,
    message: string,
    details: { balance?: number; required?: number; shortfall?: number } = {},
  ) {
    super(message);
    this.name = "WalletGiftError";
    this.code = code;
    Object.assign(this, details);
  }
}

function userIdCandidates(userId: unknown) {
  const value = String(userId || "");
  return [
    value,
    ...(mongoose.Types.ObjectId.isValid(value) ? [new mongoose.Types.ObjectId(value)] : []),
    ...(/^\d+$/.test(value) ? [Number(value)] : []),
  ];
}

export async function findStudentAccountByPhone(phoneInput: unknown) {
  const phone = String(phoneInput ?? "").trim();
  const variants = authPhoneLookupVariants(phone);
  if (!variants.length) {
    throw new WalletGiftError("INVALID_PHONE", "أدخل رقم جوال سعودي صحيحًا.");
  }
  const matches = await User.find({
    role: "student",
    isActive: { $ne: false },
    $or: [
      { phone: { $in: variants } },
      { whatsappPhone: { $in: variants } },
    ],
  }).select("_id username fullName phone whatsappPhone").lean();
  const uniqueMatches = Array.from(
    new Map(matches.map((user) => [String(user._id), user])).values(),
  );
  if (uniqueMatches.length === 0) {
    throw new WalletGiftError(
      "RECIPIENT_NOT_FOUND",
      "لا يوجد حساب طالب مرتبط بهذا الرقم. اطلب من المستلم إنشاء حساب وربط جواله أولًا.",
    );
  }
  if (uniqueMatches.length > 1) {
    throw new WalletGiftError(
      "RECIPIENT_PHONE_AMBIGUOUS",
      "هذا الرقم مرتبط بأكثر من حساب؛ لا يمكن إتمام الإهداء بأمان.",
    );
  }
  return uniqueMatches[0];
}

export async function createWalletSubscriptionGift(input: {
  buyerUserId: string;
  recipientPhone: unknown;
  plan: GiftPlan;
  requestKey: string;
}) {
  const buyerUserId = String(input.buyerUserId);
  const requestKey = String(input.requestKey || "");
  const price = Number(input.plan.priceSar);
  const durationDays = Number(input.plan.durationDays);
  if (!/^[a-f\d-]{36}$/i.test(requestKey)) {
    throw new WalletGiftError("INVALID_REQUEST", "تعذر التحقق من طلب الإهداء. أعد المحاولة.");
  }
  if (!Number.isFinite(price) || price <= 0 || !Number.isInteger(durationDays) || durationDays < 1) {
    throw new WalletGiftError("INVALID_PLAN", "الخطة المختارة غير متاحة للإهداء.");
  }

  const priorGift = await WalletGiftPurchase.findOne({ buyerUserId, requestKey }).lean();
  if (priorGift) {
    return { gift: priorGift, alreadyCompleted: true };
  }

  const recipient = await findStudentAccountByPhone(input.recipientPhone);
  const recipientUserId = String(recipient._id);
  if (recipientUserId === buyerUserId) {
    throw new WalletGiftError("SELF_GIFT", "لا يمكن إهداء الاشتراك إلى حسابك.");
  }

  const session = await mongoose.startSession();
  let result: any = null;
  try {
    await session.withTransaction(async () => {
      const existing = await WalletGiftPurchase.findOne({ buyerUserId, requestKey }).session(session);
      if (existing) {
        result = { gift: existing.toObject(), alreadyCompleted: true };
        return;
      }

      const buyer = await User.findById(buyerUserId).session(session);
      const currentRecipient = await User.findById(recipient._id).session(session);
      if (!buyer || !currentRecipient || currentRecipient.role !== "student" || currentRecipient.isActive === false) {
        throw new WalletGiftError("RECIPIENT_NOT_FOUND", "تعذر التحقق من حساب المستلم.");
      }
      const verifiedPhoneVariants = authPhoneLookupVariants(String(input.recipientPhone ?? ""));
      const currentPhoneMatches = [currentRecipient.phone, currentRecipient.whatsappPhone]
        .some((value) =>
          value &&
          authPhoneLookupVariants(String(value)).some((variant) => verifiedPhoneVariants.includes(variant))
        );
      if (!currentPhoneMatches) {
        throw new WalletGiftError("RECIPIENT_PHONE_CHANGED", "تغير رقم المستلم أثناء العملية؛ أعد بدء الإهداء.");
      }

      const now = new Date();
      const debit = await Wallet.findOneAndUpdate(
        { userId: buyerUserId, balance: { $gte: price } },
        { $inc: { balance: -price }, $set: { updatedAt: now } },
        { new: true, session },
      );
      if (!debit) {
        const wallet = await Wallet.findOne({ userId: buyerUserId }).session(session).lean();
        const balance = Number(wallet?.balance || 0);
        throw new WalletGiftError(
          "INSUFFICIENT_WALLET_BALANCE",
          "رصيد محفظتك لا يكفي؛ اشحن الرصيد ثم أكمل الإهداء.",
          { balance, required: price, shortfall: Math.max(0, Math.round((price - balance) * 100) / 100) },
        );
      }

      const activeSubscription = await Subscription.findOne({
        userId: { $in: userIdCandidates(currentRecipient._id) },
        status: "active",
        endDate: { $gt: now },
      }).sort({ endDate: -1 }).session(session);
      const currentEndDate = activeSubscription?.endDate || latestFutureSubscriptionEnd(
        now,
        currentRecipient.subscription?.endDate,
        (currentRecipient as any).subscriptionExpiry,
      );
      const { startDate, endDate } = subscriptionPeriod(now, durationDays, currentEndDate);
      const [subscription] = await Subscription.create([{
        userId: currentRecipient._id,
        type: input.plan.type as ISubscription["type"],
        status: "active" as const,
        startDate,
        endDate,
        autoRenew: false,
        paymentMethod: "wallet" as const,
        price,
        planKey: input.plan.key,
        durationDays,
        currency: "SAR",
        notes: "اشتراك مُهدى من مستخدم آخر",
      }], { session });

      await User.updateOne(
        { _id: currentRecipient._id },
        {
          $set: {
            subscription: {
              type: input.plan.type,
              status: "active",
              startDate: startDate.toISOString(),
              endDate: endDate.toISOString(),
            },
          },
        },
        { session },
      );

      const [gift] = await WalletGiftPurchase.create([{
        requestKey,
        buyerUserId,
        recipientUserId,
        subscriptionId: subscription._id,
        planKey: input.plan.key,
        planType: input.plan.type,
        amount: price,
        createdAt: now,
      }], { session });

      await WalletTransaction.create([{
        userId: buyerUserId,
        type: "debit",
        amount: price,
        description: `إهداء اشتراك ${input.plan.type} إلى ${currentRecipient.fullName || currentRecipient.username}`,
        balanceAfter: debit.balance,
        toUserId: recipientUserId,
        ref: `wallet-gift:${String(gift._id)}`,
        createdAt: now,
      }], { session });

      result = {
        gift: gift.toObject(),
        recipientName: currentRecipient.fullName || currentRecipient.username,
        startDate,
        endDate,
        alreadyCompleted: false,
      };
    });
  } catch (error) {
    if ((error as any)?.code === 11000) {
      const existing = await WalletGiftPurchase.findOne({ buyerUserId, requestKey }).lean();
      if (existing) return { gift: existing, alreadyCompleted: true };
    }
    throw error;
  } finally {
    await session.endSession();
  }

  return result;
}
