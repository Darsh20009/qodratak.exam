import mongoose from "mongoose";
import {
  MonthlyLeaderboardAward,
  MonthlyLeaderboardReport,
  Subscription,
  TestResult,
  User,
  Wallet,
  WalletTransaction,
} from "../mongodb/models";
import { logger } from "../lib/logger";
import { getAdminPhone } from "./adminWhatsAppNotifications";
import { sendWhatsAppText } from "./whatsappService";
import { normalizeSaudiPhone } from "./phoneOtpService";
import { isPublicLeaderboardEntry } from "./publicLeaderboard";

const RIYADH_OFFSET_MS = 3 * 60 * 60 * 1000;
const REPORT_LEASE_MS = 10 * 60 * 1000;
const REWARD_NOTICE_LEASE_MS = 2 * 60 * 1000;
const MAX_REPORT_ATTEMPTS = 3;
const MAX_REWARD_NOTICE_ATTEMPTS = 3;

export interface RiyadhMonth {
  year: number;
  month: number;
}

export function currentRiyadhMonth(now = new Date()): RiyadhMonth {
  const local = new Date(now.getTime() + RIYADH_OFFSET_MS);
  return { year: local.getUTCFullYear(), month: local.getUTCMonth() + 1 };
}

export function riyadhMonthBounds(year: number, month: number) {
  if (!Number.isInteger(year) || year < 2000 || year > 2200 || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error("Invalid leaderboard month");
  }
  const startUtc = Date.UTC(year, month - 1, 1) - RIYADH_OFFSET_MS;
  const endUtc = Date.UTC(year, month, 1) - RIYADH_OFFSET_MS;
  return { start: new Date(startUtc), end: new Date(endUtc) };
}

export function leaderboardMonthKey({ year, month }: RiyadhMonth) {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function leaderboardMonthLabel(year: number, month: number) {
  return new Intl.DateTimeFormat("ar-SA", {
    month: "long",
    year: "numeric",
    timeZone: "Asia/Riyadh",
  }).format(new Date(Date.UTC(year, month - 1, 15, 12)));
}

export function isClosedRiyadhMonth(year: number, month: number, now = new Date()) {
  const current = currentRiyadhMonth(now);
  return year < current.year || (year === current.year && month < current.month);
}

type MonthlyLeaderboardAggregate = {
  _id: string;
  averageScore: number;
  testCount: number;
};

type MonthlyLeaderboardStudent = {
  _id: unknown;
  username?: string;
};

function validMongoUserId(value: unknown): value is string {
  const id = String(value ?? "");
  return mongoose.Types.ObjectId.isValid(id) && id.length === 24 && isPublicLeaderboardEntry({ userId: id });
}

export function rankMonthlyLeaderboardEntries(
  groups: MonthlyLeaderboardAggregate[],
  students: MonthlyLeaderboardStudent[],
) {
  const usersById = new Map(students.map((user) => [String(user._id), user]));
  return groups
    .filter((group) =>
      validMongoUserId(group._id)
      && usersById.has(String(group._id))
      && Number.isFinite(group.averageScore)
      && group.averageScore >= 0
      && group.averageScore <= 100
      && Number.isFinite(group.testCount)
      && group.testCount > 0,
    )
    .map((group) => ({
      userId: String(group._id),
      username: usersById.get(String(group._id))?.username || "طالب",
      rawAverage: group.averageScore,
      testCount: group.testCount,
    }))
    .sort((a, b) =>
      b.rawAverage - a.rawAverage ||
      b.testCount - a.testCount ||
      a.userId.localeCompare(b.userId),
    )
    .map((entry, index) => ({
      userId: entry.userId,
      username: entry.username,
      averageScore: Math.round(entry.rawAverage * 10) / 10,
      testCount: Number(entry.testCount),
      currentRank: index + 1,
    }));
}

export async function getMonthlyLeaderboardEntries(year: number, month: number) {
  const { start, end } = riyadhMonthBounds(year, month);
  const groups = await TestResult.aggregate<{
    _id: string;
    averageScore: number;
    testCount: number;
  }>([
    {
      $match: {
        completedAt: { $gte: start, $lt: end },
        totalQuestions: { $gt: 0 },
        percentage: { $gte: 0, $lte: 100 },
        userId: { $type: "string" },
      },
    },
    {
      $group: {
        _id: "$userId",
        averageScore: { $avg: "$percentage" },
        testCount: { $sum: 1 },
      },
    },
    { $sort: { averageScore: -1, testCount: -1, _id: 1 } },
  ]);

  const ids = groups.map((group) => String(group._id)).filter(validMongoUserId);
  const users = ids.length
    ? await User.find({
        _id: { $in: ids.map((id) => new mongoose.Types.ObjectId(id)) },
        role: "student",
        isActive: { $ne: false },
      })
        .select("username")
        .lean()
    : [];
  return rankMonthlyLeaderboardEntries(groups, users);
}

export async function getMonthlyLeaderboardSnapshot(year: number, month: number) {
  const entries = await getMonthlyLeaderboardEntries(year, month);
  const topThree = entries.slice(0, 3);
  const { start, end } = riyadhMonthBounds(year, month);
  const monthKey = leaderboardMonthKey({ year, month });
  const [results, wallets, awards] = await Promise.all([
    topThree.length
      ? TestResult.find({
          userId: { $in: topThree.map((entry) => entry.userId) },
          completedAt: { $gte: start, $lt: end },
          totalQuestions: { $gt: 0 },
          percentage: { $gte: 0, $lte: 100 },
        })
          .select("userId testName testType program percentage completedAt score totalQuestions")
          .sort({ completedAt: -1 })
          .lean()
      : Promise.resolve([]),
    topThree.length
      ? Wallet.find({ userId: { $in: topThree.map((entry) => entry.userId) } }).select("userId balance").lean()
      : Promise.resolve([]),
    MonthlyLeaderboardAward.find({ monthKey }).select("userId rank rewardType amount months status whatsappStatus").lean(),
  ]);

  const walletByUser = new Map(wallets.map((wallet) => [String(wallet.userId), Number(wallet.balance || 0)]));
  const resultsByUser = new Map<string, any[]>();
  for (const result of results) {
    const userId = String(result.userId);
    const list = resultsByUser.get(userId) || [];
    if (list.length < 5) {
      list.push({
        testName: result.testName || result.testType || result.program || "اختبار",
        percentage: Number(result.percentage || 0),
        completedAt: result.completedAt,
        score: Number(result.score || 0),
        totalQuestions: Number(result.totalQuestions || 0),
      });
      resultsByUser.set(userId, list);
    }
  }
  const awardByUser = new Map(awards.map((award) => [String(award.userId), award]));

  return {
    month: { year, month, key: monthKey, label: leaderboardMonthLabel(year, month) },
    year,
    monthNumber: month,
    monthLabel: leaderboardMonthLabel(year, month),
    isClosed: isClosedRiyadhMonth(year, month),
    totalEligibleStudents: entries.length,
    winners: topThree.map((entry) => {
      const award = awardByUser.get(entry.userId);
      return {
        ...entry,
        rank: entry.currentRank,
        walletBalance: walletByUser.get(entry.userId) ?? 0,
        recentResults: resultsByUser.get(entry.userId) || [],
        award: award
          ? {
              rank: award.rank,
              rewardType: award.rewardType,
              amount: award.amount,
              months: award.months,
              status: award.status,
              whatsappStatus: award.whatsappStatus,
            }
          : null,
      };
    }),
    awards: awards.map((award) => ({
      userId: String(award.userId),
      rank: award.rank,
      rewardType: award.rewardType,
      amount: award.amount,
      months: award.months,
      status: award.status,
      whatsappStatus: award.whatsappStatus,
    })),
  };
}

function addCalendarMonths(base: Date, months: number) {
  const result = new Date(base);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

async function applyWalletReward(award: any, winner: any, amount: number, adminId: string) {
  const userId = String(winner.userId);
  const wallet = await Wallet.findOneAndUpdate(
    { userId, appliedRewardKeys: { $ne: award.awardKey } },
    {
      $setOnInsert: { userId },
      $inc: { balance: amount, totalEarned: amount },
      $addToSet: { appliedRewardKeys: award.awardKey },
      $set: { updatedAt: new Date(), username: winner.username },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  ).catch(async (error: any) => {
    if (error?.code === 11000) return Wallet.findOne({ userId });
    throw error;
  });
  if (!wallet) throw new Error("تعذر فتح محفظة الطالب");

  const alreadyLogged = await WalletTransaction.findOne({ ref: award.awardKey }).lean();
  if (!alreadyLogged) {
    await WalletTransaction.create({
      userId,
      type: "credit",
      amount,
      description: `مكافأة المركز ${winner.currentRank} في المتصدرين الشهريين ${award.monthKey}`,
      balanceAfter: wallet.balance,
      adminId,
      ref: award.awardKey,
    }).catch(async (error: any) => {
      if (error?.code !== 11000) throw error;
    });
  }
  return Number(wallet.balance || 0);
}

async function applySubscriptionReward(award: any, winner: any, months: number) {
  const user = await User.findById(winner.userId);
  if (!user) throw new Error("حساب الطالب غير موجود");

  const now = new Date();
  const transactionId = `monthly-leaderboard:${award.awardKey}`;
  let subscription = await Subscription.findOne({ transactionId });
  if (subscription) {
    const existingMirrorEnd = user.subscription?.endDate ? new Date(user.subscription.endDate) : null;
    if (!existingMirrorEnd || existingMirrorEnd < subscription.endDate || user.subscription?.status !== "active") {
      user.subscription = {
        type: subscription.type,
        status: "active",
        startDate: subscription.startDate.toISOString(),
        endDate: subscription.endDate.toISOString(),
      };
      (user as any).subscriptionStatus = "active";
      (user as any).subscriptionEndDate = subscription.endDate;
      await user.save();
    }
    return { subscriptionId: subscription._id, endDate: subscription.endDate };
  }

  const identityCandidates: Array<string | number | mongoose.Types.ObjectId> = [
    String(user._id),
    user._id as mongoose.Types.ObjectId,
  ];
  const latestSubscription = await Subscription.findOne({
    userId: { $in: identityCandidates },
    status: "active",
    endDate: { $gt: now },
  }).sort({ endDate: -1 });
  const legacyEnd = user.subscription?.endDate ? new Date(user.subscription.endDate) : null;
  const currentEnd = latestSubscription?.endDate && latestSubscription.endDate > now
    ? latestSubscription.endDate
    : legacyEnd && legacyEnd > now
      ? legacyEnd
      : null;
  const startDate = currentEnd || now;
  const endDate = addCalendarMonths(startDate, months);
  const planType = latestSubscription?.type && latestSubscription.type !== "free"
    ? latestSubscription.type
    : user.subscription?.type && user.subscription.type !== "free"
      ? user.subscription.type
      : "Pro";
  const validPlanTypes = ["free", "Pro", "Pro Life", "Pro Life Plus"];
  const safePlanType = (validPlanTypes.includes(planType) ? planType : "Pro") as
    "free" | "Pro" | "Pro Life" | "Pro Life Plus";

  try {
    subscription = await Subscription.create({
      userId: user._id,
      type: safePlanType,
      status: "active",
      startDate,
      endDate,
      autoRenew: false,
      paymentMethod: "manual",
      transactionId,
      planKey: `leaderboard-reward-${award.monthKey}`,
      durationDays: Math.ceil((endDate.getTime() - startDate.getTime()) / 86_400_000),
      currency: "SAR",
      price: 0,
      notes: `مكافأة ${months} ${months === 1 ? "شهر" : "أشهر"} للمركز ${winner.currentRank} في المتصدرين ${award.monthKey}`,
    });
  } catch (error: any) {
    if (error?.code !== 11000) throw error;
    subscription = await Subscription.findOne({ transactionId });
    if (!subscription) throw error;
  }

  const existingMirrorEnd = user.subscription?.endDate ? new Date(user.subscription.endDate) : null;
  if (!existingMirrorEnd || existingMirrorEnd < endDate || user.subscription?.status !== "active") {
    user.subscription = {
      type: safePlanType,
      status: "active",
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
    };
    (user as any).subscriptionStatus = "active";
    (user as any).subscriptionEndDate = endDate;
    await user.save();
  }
  return { subscriptionId: subscription._id, endDate };
}

export async function applyMonthlyLeaderboardAward(input: {
  year: number;
  month: number;
  userId: string;
  rank: number;
  rewardType: "wallet" | "subscription";
  amount?: number;
  months?: number;
  adminId: string;
}) {
  const monthKey = leaderboardMonthKey({ year: input.year, month: input.month });
  if (!isClosedRiyadhMonth(input.year, input.month)) {
    throw new Error("لا يمكن اعتماد جوائز الشهر قبل انتهائه");
  }

  const snapshot = await getMonthlyLeaderboardSnapshot(input.year, input.month);
  const winner = snapshot.winners.find((entry) => entry.rank === input.rank && entry.userId === input.userId);
  if (!winner) throw new Error("هذا الطالب لم يعد ضمن ترتيب الشهر المحدد");

  const awardKey = `${monthKey}:${input.userId}`;
  const now = new Date();
  let award: any;
  try {
    award = await MonthlyLeaderboardAward.findOneAndUpdate(
      { awardKey },
      {
        $setOnInsert: {
          awardKey,
          monthKey,
          userId: input.userId,
          username: winner.username,
          rank: input.rank,
          rewardType: input.rewardType,
          amount: input.rewardType === "wallet" ? input.amount : undefined,
          months: input.rewardType === "subscription" ? input.months : undefined,
          status: "pending",
          whatsappStatus: "pending",
          whatsappAttempts: 0,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
  } catch (error: any) {
    if (error?.code !== 11000) throw error;
    award = await MonthlyLeaderboardAward.findOne({ awardKey });
  }
  if (!award) throw new Error("تعذر حفظ قرار المكافأة");
  if (award.status === "applied") return { alreadyApplied: true, award: award.toObject() };
  if (award.rewardType !== input.rewardType
    || Number(award.amount || 0) !== Number(input.amount || 0)
    || Number(award.months || 0) !== Number(input.months || 0)) {
    throw new Error("توجد مكافأة أخرى مسجلة لهذا الطالب وهذا الشهر");
  }

  const claimed: any = await MonthlyLeaderboardAward.findOneAndUpdate(
    {
      awardKey,
      $or: [
        { status: { $in: ["pending", "failed"] } },
        { status: "applying", leaseExpiresAt: { $lte: now } },
      ],
    },
    {
      $set: {
        status: "applying",
        appliedBy: input.adminId,
        leaseExpiresAt: new Date(now.getTime() + REPORT_LEASE_MS),
      },
    },
    { new: true },
  );
  if (!claimed) {
    const latest: any = await MonthlyLeaderboardAward.findOne({ awardKey });
    const alreadyApplied = latest?.status === "applied";
    return { alreadyApplied, alreadyInProgress: !alreadyApplied, award: latest?.toObject() };
  }
  award = claimed;

  try {
    const applied = input.rewardType === "wallet"
      ? { walletBalance: await applyWalletReward(award, winner, Number(input.amount), input.adminId) }
      : await applySubscriptionReward(award, winner, Number(input.months));
    award.status = "applied";
    award.appliedAt = new Date();
    award.leaseExpiresAt = undefined;
    if ("walletBalance" in applied) award.walletBalance = applied.walletBalance;
    if ("subscriptionId" in applied) award.subscriptionId = applied.subscriptionId;
    award.whatsappStatus = "pending";
    await award.save();
    return { alreadyApplied: false, award: award.toObject() };
  } catch (error) {
    award.status = "failed";
    award.leaseExpiresAt = undefined;
    await award.save().catch(() => undefined);
    throw error;
  }
}

export async function processMonthlyLeaderboardRewardNotices() {
  for (let processed = 0; processed < 10; processed += 1) {
    const now = new Date();
    const award: any = await MonthlyLeaderboardAward.findOneAndUpdate(
      {
        status: "applied",
        whatsappAttempts: { $lt: MAX_REWARD_NOTICE_ATTEMPTS },
        $or: [
          { whatsappStatus: { $in: ["pending", "failed"] } },
          { whatsappStatus: "sending", leaseExpiresAt: { $lte: now } },
        ],
      },
      {
        $set: { whatsappStatus: "sending", leaseExpiresAt: new Date(now.getTime() + REWARD_NOTICE_LEASE_MS), whatsappUpdatedAt: now },
        $inc: { whatsappAttempts: 1 },
      },
      { new: true, sort: { createdAt: 1 } },
    );
    if (!award) return;
    try {
      const user = await User.findById(award.userId).select("fullName username phone whatsappPhone notifWhatsApp").lean();
      const rawPhone = user?.whatsappPhone || user?.phone;
      const phone = rawPhone ? normalizeSaudiPhone(rawPhone) : "";
      if (!phone || user?.notifWhatsApp === false) {
        award.whatsappStatus = "skipped";
        award.whatsappUpdatedAt = new Date();
        award.leaseExpiresAt = undefined;
        await award.save();
        continue;
      }

      const reward = award.rewardType === "wallet"
        ? `${Number(award.amount || 0).toFixed(2)} ريال أُضيفت إلى محفظتك في قدراتك`
        : `تم تفعيل ${award.months} ${Number(award.months) === 1 ? "شهر مجاني" : "أشهر مجانية"} لاشتراكك`;
      await sendWhatsAppText(
        phone,
        `مبروك ${user?.fullName || user?.username || "يا بطل"}! حصلت على المركز ${award.rank} في ترتيب قدراتك لشهر ${award.monthKey}.\nجائزتك: ${reward}.\nنتمنى لك مزيدًا من التميز.`,
        "customer_reward",
      );
      award.whatsappStatus = "sent";
    } catch (error) {
      award.whatsappStatus = "failed";
      logger.warn({ error, awardKey: award.awardKey }, "Monthly leaderboard congratulations could not be sent");
    }
    award.whatsappUpdatedAt = new Date();
    award.leaseExpiresAt = undefined;
    await award.save();
  }
}

export function reportMonthDue(now = new Date()): RiyadhMonth | null {
  const local = new Date(now.getTime() + RIYADH_OFFSET_MS);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth() + 1;
  const day = local.getUTCDate();
  const hour = local.getUTCHours();
  if (day === 1) {
    const previous = new Date(Date.UTC(year, month - 2, 1));
    return { year: previous.getUTCFullYear(), month: previous.getUTCMonth() + 1 };
  }
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day === lastDay && hour >= 20 ? { year, month } : null;
}

export async function sendMonthlyLeaderboardReport(year: number, month: number) {
  const monthKey = leaderboardMonthKey({ year, month });
  const now = new Date();
  let report: any;
  let ownsReport = false;
  report = await MonthlyLeaderboardReport.findOne({ monthKey });
  if (!report) {
    try {
      report = await MonthlyLeaderboardReport.create({
        monthKey,
        year,
        month,
        status: "sending",
        attempts: 1,
        leaseExpiresAt: new Date(now.getTime() + REPORT_LEASE_MS),
      });
      ownsReport = true;
    } catch (error: any) {
      if (error?.code !== 11000) throw error;
      report = await MonthlyLeaderboardReport.findOne({ monthKey });
    }
  }
  if (!report || report.status === "sent") return false;
  if (Number(report.attempts || 0) >= MAX_REPORT_ATTEMPTS) return false;
  if (!ownsReport) {
    if (report.status === "sending" && report.leaseExpiresAt && report.leaseExpiresAt > now) return false;
    const claimed: any = await MonthlyLeaderboardReport.findOneAndUpdate(
      {
        _id: report._id,
        attempts: { $lt: MAX_REPORT_ATTEMPTS },
        $or: [
          { status: "failed" },
          { status: "sending", leaseExpiresAt: { $lte: now } },
        ],
      },
      {
        $set: { year, month, status: "sending", leaseExpiresAt: new Date(now.getTime() + REPORT_LEASE_MS), lastError: undefined },
        $inc: { attempts: 1 },
      },
      { new: true },
    );
    if (!claimed) return false;
    report = claimed;
  }

  try {
    const snapshot = await getMonthlyLeaderboardSnapshot(year, month);
    const lines = [
      `نتائج المتصدرين لشهر ${snapshot.monthLabel}`,
      `عدد الطلاب أصحاب نتائج فعلية: ${snapshot.totalEligibleStudents}`,
      ...snapshot.winners.map((winner) => [
        `${winner.rank}. ${winner.username}`,
        `المتوسط: ${winner.averageScore}% | الاختبارات: ${winner.testCount}`,
        ...winner.recentResults.slice(0, 3).map((result: any) =>
          `   • ${result.testName}: ${result.percentage}%`,
        ),
      ].join("\n")),
      "",
      "راجعي لوحة الإدارة لاختيار مكافأة كل متصدر واعتمادها. لن تُمنح أي مكافأة قبل اعتمادك.",
    ];
    await sendWhatsAppText(await getAdminPhone(), lines.join("\n"), "admin_monthly_report");
    report.status = "sent";
    report.sentAt = new Date();
    report.lastError = undefined;
    report.leaseExpiresAt = undefined;
    await report.save();
    return true;
  } catch (error: any) {
    report.status = "failed";
    report.lastError = String(error?.message || error).slice(0, 400);
    report.leaseExpiresAt = undefined;
    await report.save();
    throw error;
  }
}

export function startMonthlyLeaderboardSchedulers() {
  const tick = async () => {
    try {
      await processMonthlyLeaderboardRewardNotices();
      const due = reportMonthDue();
      if (due) await sendMonthlyLeaderboardReport(due.year, due.month);
    } catch (error) {
      logger.error({ error }, "Monthly leaderboard notification task failed");
    }
  };
  void tick();
  setInterval(() => void tick(), 60_000);
}
