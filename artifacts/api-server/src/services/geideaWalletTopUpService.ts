import mongoose from "mongoose";
import { User, Wallet, WalletTopUpPayment, WalletTransaction } from "../mongodb/models";
import { logger } from "../lib/logger";
import {
  fetchGeideaOrdersByMerchantReference,
  geideaPaymentIsFailed,
  geideaPaymentIsSuccessful,
} from "./geideaService";

const ACTIVE_PAYMENT_STATUSES = ["session_created", "pending"] as const;

export async function reconcileGeideaWalletTopUp(
  paymentId: string,
  options: { alreadyClaimed?: boolean } = {},
) {
  const payment = await WalletTopUpPayment.findById(paymentId);
  if (!payment) return null;
  if (payment.paymentStatus === "paid" || payment.paymentStatus === "failed") return payment;
  if (!options.alreadyClaimed) {
    const now = new Date();
    const claimed = await WalletTopUpPayment.findOneAndUpdate({
      _id: payment._id,
      status: "pending",
      paymentStatus: { $in: ACTIVE_PAYMENT_STATUSES },
      $or: [
        { providerNextCheckAt: { $exists: false } },
        { providerNextCheckAt: { $lte: now } },
      ],
    }, {
      $set: { providerNextCheckAt: new Date(now.getTime() + 5_000) },
    }, { new: true }).select("_id");
    if (!claimed) return WalletTopUpPayment.findById(payment._id);
  }

  const orders = await fetchGeideaOrdersByMerchantReference(payment.providerMerchantReferenceId);
  const order = orders
    .filter((candidate) =>
      String(candidate?.merchantReferenceId || "") === payment.providerMerchantReferenceId
    )
    .sort((left, right) =>
      new Date(right?.updatedAt || right?.createdAt || 0).getTime() -
      new Date(left?.updatedAt || left?.createdAt || 0).getTime()
    )[0];

  if (!order) {
    await WalletTopUpPayment.updateOne(
      { _id: payment._id, paymentStatus: { $in: ACTIVE_PAYMENT_STATUSES } },
      {
        $set: {
          paymentStatus: "pending",
          providerStatus: "provider_confirmation_pending",
          providerNextCheckAt: new Date(Date.now() + 15_000),
          updatedAt: new Date(),
        },
      },
    );
    return WalletTopUpPayment.findById(payment._id);
  }

  const orderCurrency = String(order.currency || "").toUpperCase();
  const orderAmount = Number(order.amount);
  const mismatches = [
    ...(orderCurrency !== "SAR" ? ["currency"] : []),
    ...(!Number.isFinite(orderAmount) || orderAmount.toFixed(2) !== Number(payment.amount).toFixed(2)
      ? ["amount"]
      : []),
  ];
  if (
    mismatches.length ||
    String(order.merchantReferenceId || "") !== payment.providerMerchantReferenceId
  ) {
    logger.error(
      { paymentId: String(payment._id), mismatches },
      "Geidea wallet top-up order did not match the expected amount or currency",
    );
    await WalletTopUpPayment.updateOne(
      { _id: payment._id, paymentStatus: { $in: ACTIVE_PAYMENT_STATUSES } },
      {
        $set: {
          paymentStatus: "pending",
          providerStatus: `verification_mismatch:${mismatches.join(",") || "merchant_reference"}`,
          providerNextCheckAt: new Date(Date.now() + 15_000),
          updatedAt: new Date(),
        },
      },
    );
    return WalletTopUpPayment.findById(payment._id);
  }

  const providerStatus = `${String(order.status || "")}:${String(order.detailedStatus || "")}`;
  const expected = {
    merchantReferenceId: payment.providerMerchantReferenceId,
    amount: Number(payment.amount),
  };
  if (!geideaPaymentIsSuccessful(order, expected)) {
    const failed = geideaPaymentIsFailed(order);
    await WalletTopUpPayment.updateOne(
      { _id: payment._id, paymentStatus: { $in: ACTIVE_PAYMENT_STATUSES } },
      {
        $set: {
          status: failed ? "failed" : "pending",
          paymentStatus: failed ? "failed" : "pending",
          providerStatus,
          providerNextCheckAt: failed ? undefined : new Date(Date.now() + 15_000),
          updatedAt: new Date(),
        },
      },
    );
    return WalletTopUpPayment.findById(payment._id);
  }

  const now = new Date();
  const session = await mongoose.startSession();
  let result: any = null;
  try {
    await session.withTransaction(async () => {
      const current = await WalletTopUpPayment.findOne({
        _id: payment._id,
        status: "pending",
        paymentStatus: { $in: ACTIVE_PAYMENT_STATUSES },
        providerMerchantReferenceId: payment.providerMerchantReferenceId,
      }).session(session);
      if (!current) {
        result = await WalletTopUpPayment.findById(payment._id).session(session);
        return;
      }
      const user = await User.findById(current.userId).session(session);
      if (!user) throw new Error("WALLET_TOPUP_USER_NOT_FOUND");

      const updated = await WalletTopUpPayment.findOneAndUpdate(
        {
          _id: current._id,
          status: "pending",
          paymentStatus: { $in: ACTIVE_PAYMENT_STATUSES },
        },
        {
          $set: {
            status: "paid",
            paymentStatus: "paid",
            providerOrderId: String(order.orderId || ""),
            providerStatus,
            paidAt: now,
            updatedAt: now,
          },
        },
        { new: true, session },
      );
      if (!updated) return;

      const wallet = await Wallet.findOneAndUpdate(
        { userId: String(user._id) },
        {
          $inc: { balance: Number(current.amount) },
          $set: { updatedAt: now },
          $setOnInsert: {
            username: user.username || "",
            totalEarned: 0,
          },
        },
        { new: true, upsert: true, session, setDefaultsOnInsert: true },
      );
      await WalletTransaction.create([{
        userId: String(user._id),
        type: "credit",
        amount: Number(current.amount),
        description: "شحن المحفظة عبر Geidea",
        balanceAfter: wallet.balance,
        ref: `geidea-wallet-topup:${String(current._id)}`,
        createdAt: now,
      }], { session });
      result = updated;
    });
  } finally {
    await session.endSession();
  }
  return result || WalletTopUpPayment.findById(payment._id);
}

export async function reconcileOutstandingGeideaWalletTopUps() {
  const now = new Date();
  for (let i = 0; i < 5; i++) {
    const payment = await WalletTopUpPayment.findOneAndUpdate({
      status: "pending",
      paymentStatus: { $in: ACTIVE_PAYMENT_STATUSES },
      providerMerchantReferenceId: { $exists: true, $ne: null },
      $or: [
        { providerNextCheckAt: { $exists: false } },
        { providerNextCheckAt: { $lte: now } },
      ],
    }, {
      $set: { providerNextCheckAt: new Date(now.getTime() + 5_000) },
    }, { sort: { createdAt: 1 }, new: true }).select("_id");
    if (!payment) break;
    try {
      await reconcileGeideaWalletTopUp(String(payment._id), { alreadyClaimed: true });
    } catch (error) {
      logger.warn(
        { paymentId: String(payment._id), error },
        "Could not reconcile a wallet top-up; payment remains pending",
      );
    }
  }
}
