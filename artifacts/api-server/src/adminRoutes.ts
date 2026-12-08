import { Router, Request as ExpressRequest, Response, NextFunction } from 'express';
import { Readable } from 'node:stream';
type Request = ExpressRequest<Record<string, string>>;
import bcrypt from 'bcryptjs';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import {
  BootstrapInitialAdminBody,
  RecoverAdminAccessBody,
  SendAdminTestInvoiceBody,
  SendAdminTestInvoiceResponse,
} from '@workspace/api-zod';
import { mongoStorage } from './mongodb/mongoStorage';
import { storage } from './storage';
import { Question, ChatMessage, Admin, WhatsAppMessage, FoundationContent, PlatformReview, Institution, InstitutionRequest, User, TahsiliQuestion, TahsiliQuestionDraft, type TahsiliDraftSubject } from './mongodb/models';
import { LearningContentNode, QuestionLearningMap } from './mongodb/learningContentModels';
import {
  buildControlledSampleMappings,
  CONTROLLED_TAXONOMY_NODES,
  CONTROLLED_TAXONOMY_VERSION,
} from './learning/taxonomyRegistry';
import { sendMailboxEmail, sendSubscriptionApprovalEmail } from './services/emailService';
import { Subscription } from './mongodb/models';
import {
  deleteInboxMessage,
  deleteMailboxMessage,
  getInboxMessage,
  getMailboxMessage,
  getMailboxConfig,
  listInboxMessages,
  listSentMessages,
  markMailboxMessage,
  markInboxMessage,
} from './services/emailInboxService';
import {
  notifyAdminNewStudent,
  notifyAdminSubscription,
  notifyStudentSubscriptionActivated,
  sendAdminFinancialReport,
  sendWhatsAppCampaign,
} from './services/adminWhatsAppNotifications';
import { createAdminAccessToken, verifyAdminAccessToken } from './adminSessionToken';
import { fetchR2VerbalObject, isR2Configured, writeR2File, writeR2Object } from './services/qudratVerbalBookFilesService';
import { AdminVideoAsset, AdminVideoCounter } from './mongodb/adminVideoLibraryModels';
import { TAHSILI_PLAYLIST_REFERENCES, TAHSILI_SOURCE_CATALOG } from './services/tahsiliSourceCatalog';
import {
  getPrivateQuestionImageOriginal,
  prepareQuestionImage,
  processQuestionImage,
} from './services/questionImageProcessor';
import {
  hasPersistentMediaStorage,
  PersistentMediaStorageUnavailableError,
  storeMediaBuffer,
} from './services/mediaStorage';
import { extractQuestionFromImages } from './services/aiService';
import {
  connectWhatsApp,
  disconnectWhatsApp,
  getRecentWhatsAppMessages,
  getWhatsAppStatus,
  sendWhatsAppText,
  whatsAppErrorResponse,
} from './services/whatsappService';
import { getClientIp } from './middleware/sessionIp';
import {
  GeideaConfigurationError,
  GeideaRequestError,
  isGeideaConfigured,
  refundGeideaOrder,
} from './services/geideaService';
import { subscriptionInvoiceNumber } from './services/geideaPaymentService';
import { createSubscriptionInvoiceUrl } from './services/invoiceAccess';
import { buildAdminTestInvoiceMessage, normalizeAdminTestInvoicePhone } from './services/adminTestInvoice';
import { adminBootstrapReason, adminPreviewRecoveryReason, matchesAdminBootstrapToken } from './services/adminBootstrap';

const router = Router();
const adminBootstrapAttempts = new Map<string, { count: number; resetAt: number }>();
const adminTestInvoiceSentAt = new Map<string, number>();
const ADMIN_TEST_INVOICE_COOLDOWN_MS = 15 * 60_000;
const ADMIN_VIDEO_MAX_BYTES = 1024 * 1024 * 1024;
const ADMIN_VIDEO_TYPES: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.m4v': 'video/x-m4v',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
};
const adminVideoFileUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => callback(null, os.tmpdir()),
    filename: (_req, _file, callback) => callback(null, `qodratak-admin-video-${randomUUID()}`),
  }),
  limits: { fileSize: ADMIN_VIDEO_MAX_BYTES, files: 1, fields: 1, fieldSize: 1024 },
  fileFilter: (_req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase();
    callback(null, Boolean(ADMIN_VIDEO_TYPES[extension]));
  },
}).single('video');

const uploadDir = 'uploads/receipts';
const questionImagesDir = 'uploads/question-images';
[uploadDir, questionImagesDir].forEach(d => {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
});

function getDevelopmentDemoAdmin(username: string) {
  if (process.env.NODE_ENV === 'production') return null;

  const normalizedUsername = username.trim().toLowerCase();
  // Keep the development login usable even when the legacy user export has
  // been removed from a fresh checkout. This branch is never enabled in
  // production and is intentionally limited to the existing demo identity.
  if (normalizedUsername === 'admin-demo') {
    return {
      id: 'demo-admin',
      username: 'admin-demo',
      fullName: 'مدير قدراتك التجريبي',
      role: 'admin',
      isDemo: true,
      password: '$2b$10$U1dAOrsiPUiCW8OvUSutx.Oe6vl4b9zRialmhy3wHfm.ktu9ChbUC',
    };
  }

  try {
    const users = JSON.parse(fs.readFileSync('attached_assets/user.json', 'utf-8'));
    const user = users.find((candidate: any) =>
      candidate?.isDemo &&
      candidate?.role === 'admin' &&
      (
        candidate?.username?.trim().toLowerCase() === normalizedUsername ||
        candidate?.email?.trim().toLowerCase() === normalizedUsername
      )
    );

    return user || null;
  } catch {
    return null;
  }
}

async function getLocalDashboardData() {
  let localUsers: any[] = [];

  try {
    localUsers = JSON.parse(fs.readFileSync('attached_assets/user.json', 'utf-8'));
  } catch {
    localUsers = [];
  }

  const learners = localUsers.filter(user => user?.role !== 'admin');
  const activeSubscriptions = learners.filter(user =>
    user?.subscription?.status === 'active' && user?.subscription?.type !== 'free'
  );
  const totalTests = learners.reduce((total, user) => total + Number(user?.testsTaken || 0), 0);
  const scoredUsers = learners.filter(user => Number.isFinite(Number(user?.averageScore)));
  const averageScore = scoredUsers.length
    ? scoredUsers.reduce((total, user) => total + Number(user.averageScore || 0), 0) / scoredUsers.length
    : 0;
  const questions = await storage.getAllQuestions();
  const verbalQuestions = questions.filter((question: any) =>
    String(question.category || question.type || '').toLowerCase().includes('verbal')
  );

  return {
    stats: {
      users: {
        totalUsers: learners.length,
        activeToday: 0,
        activeThisWeek: 0,
        newUsersToday: 0,
        newUsersThisWeek: 0,
      },
      subscriptions: {
        totalSubscriptions: learners.length,
        activeSubscriptions: activeSubscriptions.length,
        pendingSubscriptions: 0,
        expiredSubscriptions: 0,
        cancelledSubscriptions: 0,
        newSubscriptionsToday: 0,
        newSubscriptionsThisWeek: 0,
        revenueThisMonth: 0,
      },
      tests: {
        totalTests,
        testsToday: 0,
        testsThisWeek: 0,
        averageScore,
        testsByType: {},
      },
    },
    questionCount: {
      verbal: verbalQuestions.length,
      quantitative: Math.max(0, questions.length - verbalQuestions.length),
      total: questions.length,
    },
  };
}

const uploadReceipt = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|pdf/;
    if (allowed.test(path.extname(file.originalname).toLowerCase()) && allowed.test(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('فقط ملفات الصور أو PDF مسموح بها'));
    }
  }
});

async function storeQuestionImage(buffer: Buffer, originalName: string) {
  if (!hasPersistentMediaStorage()) {
    if (process.env.NODE_ENV === 'production') {
      throw new PersistentMediaStorageUnavailableError();
    }
    const local = await processQuestionImage(buffer);
    return {
      ...local,
      imageMetadata: { storage: 'local-development', bytes: buffer.byteLength, originalName },
      imageOriginalMetadata: { storage: 'local-development', bytes: buffer.byteLength, originalName },
    };
  }

  const prepared = await prepareQuestionImage(buffer);
  const [processedAsset, originalAsset] = await Promise.all([
    storeMediaBuffer(prepared.processedBuffer, {
      folder: 'qodratak/questions/processed',
      originalName: `question-${originalName || 'image'}.png`,
      contentType: 'image/png',
      legacyDirectory: 'uploads/question-images',
      legacyUrlPrefix: '/api/uploads/question-images',
    }),
    storeMediaBuffer(prepared.originalBuffer, {
      folder: 'qodratak/questions/originals',
      originalName: originalName || 'question-image',
      contentType: `image/${prepared.format === 'jpg' ? 'jpeg' : prepared.format}`,
      legacyDirectory: 'private_uploads/question-image-originals',
      legacyUrlPrefix: '/api/admin/question-images/original',
    }),
  ]);

  return {
    imageUrl: processedAsset.url,
    originalUrl: originalAsset.url,
    processing: prepared.processing,
    imageMetadata: processedAsset,
    imageOriginalMetadata: originalAsset,
  };
}

function mediaErrorStatus(error: unknown) {
  return error instanceof PersistentMediaStorageUnavailableError ? 503 : 500;
}

const uploadQuestionImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedMimeTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
    if (allowedMimeTypes.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('يُسمح بصور PNG وJPG وWebP فقط'));
    }
  }
});

const DEFAULT_ADMIN_PERMISSIONS = [
  'view_dashboard',
  'view_students',
  'manage_students',
  'view_subscriptions',
  'manage_subscriptions',
  'manage_questions',
  'manage_tests',
  'manage_announcements',
  'manage_support',
  'manage_settings',
  'manage_exams',
  'manage_institutions',
  'manage_notifications',
  'manage_content',
  'manage_wallets',
  'manage_employees',
  'manage_accounting',
  'manage_question_reports',
  'manage_email',
];
const DEFAULT_SUPPORT_PERMISSIONS = ['view_dashboard', 'view_students', 'manage_support', 'view_question_reports'];

function requiredAdminPermission(req: Request) {
  const pathName = req.path;
  const readOnly = req.method === 'GET';
  if (pathName === '/session' || pathName === '/logout') return null;
  if (pathName.startsWith('/geidea/transactions')) return 'manage_accounting';
  if (pathName.startsWith('/learning-taxonomy')) return 'manage_content';
  if (pathName.startsWith('/dashboard')) return 'view_dashboard';
  if (pathName.startsWith('/users')) return readOnly ? 'view_students' : 'manage_students';
  if (pathName.startsWith('/subscriptions')) return readOnly ? 'view_subscriptions' : 'manage_subscriptions';
  if (pathName.startsWith('/questions') || pathName.startsWith('/question-contributions')) return readOnly ? 'view_questions' : 'manage_questions';
  if (pathName.startsWith('/test-templates')) return 'manage_tests';
  if (pathName.startsWith('/announcements') || pathName === '/broadcast-email') return 'manage_announcements';
  if (pathName.startsWith('/support-tickets') || pathName.startsWith('/whatsapp')) return 'manage_support';
  if (pathName.startsWith('/settings') || pathName.startsWith('/subscription-plan')) return 'manage_settings';
  if (pathName.startsWith('/scheduled-exams')) return 'manage_exams';
  if (pathName.startsWith('/institutions')) return 'manage_institutions';
  if (pathName.startsWith('/institution-requests')) return 'manage_institutions';
  if (pathName.startsWith('/notifications')) return 'manage_notifications';
  if (pathName.startsWith('/seasonal-exams') || pathName.startsWith('/foundation-content') || pathName.startsWith('/platform-reviews')) return 'manage_content';
  if (pathName.startsWith('/wallets') || pathName.startsWith('/leaderboard')) return 'manage_wallets';
  if (pathName.startsWith('/employees')) return 'manage_employees';
  if (pathName.startsWith('/accounting')) return 'manage_accounting';
  if (pathName.startsWith('/question-reports')) return 'manage_question_reports';
  if (pathName.startsWith('/admins')) return 'manage_admins';
  if (pathName.startsWith('/email')) return 'manage_email';
  return null;
}

function adminCan(permission: string | null, admin: any) {
  if (!permission) return true;
  if (admin?.role === 'super_admin' || admin?.role === 'system_admin') return true;
  const permissions = Array.isArray(admin?.permissions) ? admin.permissions : [];
  if (permissions.includes('all') || permissions.includes(permission)) return true;
  // Older standard admins were seeded with only these two view permissions.
  // Treat that legacy shape as the standard admin role instead of breaking access.
  if (admin?.role === 'admin' && permissions.length === 2 && permissions.includes('view_students') && permissions.includes('view_subscriptions')) {
    return DEFAULT_ADMIN_PERMISSIONS.includes(permission);
  }
  return false;
}

function effectiveAdminPermissions(admin: any) {
  if (admin?.role === 'super_admin' || admin?.role === 'system_admin') return ['all'];
  if (Array.isArray(admin?.permissions) && admin.permissions.length > 0) return admin.permissions;
  return admin?.role === 'support' ? DEFAULT_SUPPORT_PERMISSIONS : DEFAULT_ADMIN_PERMISSIONS;
}

const requireAdminAuth = async (req: Request, res: Response, next: NextFunction) => {
  let adminSession = (req.session as any)?.admin;
  if (adminSession?.isDemo) return res.status(401).json({ error: "أُلغي الدخول التجريبي؛ سجل الدخول بحساب الإدارة الفعلي" });
  const isAdminByFlag = (req.session as any)?.isAdmin && (req.session as any)?.adminId;

  if (!adminSession && !isAdminByFlag) {
    const tokenAdmin = verifyAdminAccessToken(req);
    if (tokenAdmin?.isDemo) {
      return res.status(401).json({ error: "أُلغي الدخول التجريبي؛ سجل الدخول بحساب الإدارة الفعلي" });
    }

    if (!adminSession && tokenAdmin) {
      try {
        const admin = await mongoStorage.getAdminById(tokenAdmin.adminId);
        if (admin && admin.isActive !== false) {
          adminSession = {
            adminId: String(admin._id),
            username: admin.username,
            fullName: admin.fullName,
            role: admin.role,
            permissions: effectiveAdminPermissions(admin),
          };
          (req.session as any).admin = adminSession;
        }
      } catch {
        // The standard authorization response below is intentionally generic.
      }
    }
  }

  if (!adminSession && !isAdminByFlag) {
    return res.status(401).json({ error: 'يجب تسجيل الدخول كمدير' });
  }
  if (!adminSession && isAdminByFlag) {
    try {
      const admin = await mongoStorage.getAdminById((req.session as any).adminId);
      if (admin && admin.isActive !== false) {
        (req.session as any).admin = {
          adminId: admin._id.toString(),
          username: admin.username,
          fullName: admin.fullName,
          role: admin.role,
          permissions: effectiveAdminPermissions(admin),
        };
      } else {
        return res.status(401).json({ error: 'يجب تسجيل الدخول كمدير' });
      }
    } catch {
      return res.status(401).json({ error: 'يجب تسجيل الدخول كمدير' });
    }
  }
  const admin = (req.session as any).admin;
  const permission = requiredAdminPermission(req);
  if (!adminCan(permission, admin)) {
    return res.status(403).json({ error: 'ليس لديك صلاحية للوصول إلى هذا القسم' });
  }
  next();
};

// ── AUTH ───────────────────────────────────────────────────────

function previewAdminBootstrapReason(hasAdmin: boolean, bootstrapToken = process.env.ADMIN_BOOTSTRAP_TOKEN) {
  return adminBootstrapReason({
    nodeEnv: process.env.NODE_ENV,
    replId: process.env.REPL_ID,
    hasMongoUri: Boolean(process.env.MONGODB_URI),
    bootstrapToken,
    hasAdmin,
  });
}

function previewAdminRecoveryReason() {
  return adminPreviewRecoveryReason({
    nodeEnv: process.env.NODE_ENV,
    replId: process.env.REPL_ID,
    hasMongoUri: Boolean(process.env.MONGODB_URI),
    recoveryToken: process.env.ADMIN_RECOVERY_TOKEN,
  });
}

function allowAdminBootstrapAttempt(ip: string): boolean {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const existing = adminBootstrapAttempts.get(ip);
  if (!existing || existing.resetAt <= now) {
    adminBootstrapAttempts.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= 10) return false;
  existing.count += 1;
  return true;
}

router.get('/bootstrap/status', async (req: Request, res: Response): Promise<void> => {
  res.setHeader('Cache-Control', 'no-store');
  const environmentReason = previewAdminBootstrapReason(false);
  if (environmentReason === 'production_disabled' || environmentReason === 'preview_only' || environmentReason === 'database_unavailable') {
    res.json({ available: false, recoveryAvailable: false, reason: environmentReason });
    return;
  }

  try {
    const admins = await Admin.find({})
      .select('bootstrapRecoveryAt bootstrapSetupCompletedAt previewRecoveryAt isActive')
      .limit(2).lean();
    if (admins.length > 1) {
      res.json({ available: false, recoveryAvailable: false, reason: 'multiple_admins' });
      return;
    }
    if (admins.length === 0) {
      const reason = previewAdminBootstrapReason(false);
      res.json({ available: reason === 'available', recoveryAvailable: false, reason });
      return;
    }
    if (admins[0].previewRecoveryAt) {
      res.json({ available: false, recoveryAvailable: false, reason: 'preview_recovery_used' });
      return;
    }
    if (admins[0].bootstrapRecoveryAt || admins[0].bootstrapSetupCompletedAt) {
      if (!admins[0].isActive) {
        res.json({ available: false, recoveryAvailable: false, reason: 'preview_recovery_account_inactive' });
        return;
      }
      const recoveryReason = previewAdminRecoveryReason();
      if (recoveryReason === 'available') {
        res.json({
          available: false,
          recoveryAvailable: true,
          recoveryMode: 'preview_password_reset',
          reason: 'preview_recovery_available',
        });
        return;
      }
      if (recoveryReason === 'bootstrap_secret_missing') {
        res.json({ available: false, recoveryAvailable: false, reason: 'preview_recovery_token_missing' });
        return;
      }
      res.json({ available: false, recoveryAvailable: false, reason: recoveryReason });
      return;
    }
    const reason = previewAdminBootstrapReason(false);
    const recoveryAvailable = reason === 'available';
    res.json({
      available: false,
      recoveryAvailable,
      reason: recoveryAvailable ? 'recovery_available' : reason,
    });
  } catch (error) {
    req.log.warn({ err: error }, 'Admin bootstrap status could not reach MongoDB');
    res.status(503).json({ available: false, recoveryAvailable: false, reason: 'database_unavailable' });
  }
});

router.post('/bootstrap', async (req: Request, res: Response): Promise<void> => {
  res.setHeader('Cache-Control', 'no-store');
  if (!allowAdminBootstrapAttempt(getClientIp(req) || 'unknown')) {
    res.status(429).json({ error: 'محاولات كثيرة. انتظر 15 دقيقة ثم حاول مرة أخرى.' });
    return;
  }

  const environmentReason = previewAdminBootstrapReason(false);
  if (environmentReason === 'production_disabled' || environmentReason === 'preview_only') {
    res.status(404).json({ error: 'الإعداد الأول متاح في معاينة Replit فقط.' });
    return;
  }
  if (environmentReason === 'database_unavailable' || environmentReason === 'bootstrap_secret_missing') {
    res.status(503).json({ error: 'إعداد الحساب الأول غير مكتمل في معاينة Replit.' });
    return;
  }

  const parsed = BootstrapInitialAdminBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'تحقق من الاسم والبريد واسم المستخدم وكلمة المرور ورمز الإعداد.' });
    return;
  }
  const input = parsed.data;
  if (!matchesAdminBootstrapToken(process.env.ADMIN_BOOTSTRAP_TOKEN, input.bootstrapToken)) {
    res.status(401).json({ error: 'رمز الإعداد غير صحيح.' });
    return;
  }

  try {
    if (await Admin.exists({})) {
      res.status(409).json({ error: 'تم إعداد حساب الإدارة الأول بالفعل. استخدم صفحة تسجيل الدخول.' });
      return;
    }

    await Admin.init();
    const admin = await Admin.create({
      username: input.username.trim(),
      password: await bcrypt.hash(input.password, 12),
      email: input.email.trim().toLowerCase(),
      fullName: input.fullName.trim(),
      role: 'super_admin',
      permissions: ['all'],
      isActive: true,
      bootstrapClaim: 'replit-preview-first-admin',
      bootstrapSetupCompletedAt: new Date(),
    });
    const adminIdentity = {
      adminId: String(admin._id),
      username: admin.username,
      fullName: admin.fullName,
      role: admin.role,
      permissions: effectiveAdminPermissions(admin),
    };
    (req.session as any).admin = adminIdentity;
    (req.session as any).isAdmin = true;
    (req.session as any).adminId = String(admin._id);
    (req.session as any).adminRole = adminIdentity.role;
    (req.session as any).adminUsername = adminIdentity.username;
    (req.session as any).adminPermissions = adminIdentity.permissions;
    (req.session as any).clientIp = getClientIp(req);

    req.session.save((err) => {
      if (err) {
        req.log.error({ err, adminId: String(admin._id) }, 'Initial admin was created but the session could not be saved');
        res.status(500).json({ error: 'تم إنشاء الحساب، لكن تعذر فتح الجلسة. سجّل الدخول من صفحة الإدارة.' });
        return;
      }
      res.status(201).json({
        success: true,
        admin: {
          id: String(admin._id),
          username: admin.username,
          fullName: admin.fullName,
          email: admin.email,
          role: 'super_admin',
        },
        adminAccessToken: createAdminAccessToken(adminIdentity),
      });
    });
  } catch (error: any) {
    if (error?.code === 11000) {
      res.status(409).json({ error: 'تم إعداد حساب الإدارة الأول بالفعل، أو أن اسم المستخدم/البريد مستخدم.' });
      return;
    }
    req.log.error({ err: error }, 'Initial administrator setup failed');
    res.status(500).json({ error: 'تعذر إنشاء حساب الإدارة. حاول مرة أخرى.' });
  }
});

router.post('/recovery', async (req: Request, res: Response): Promise<void> => {
  res.setHeader('Cache-Control', 'no-store');
  if (!allowAdminBootstrapAttempt(getClientIp(req) || 'unknown')) {
    res.status(429).json({ error: 'محاولات كثيرة. انتظر 15 دقيقة ثم حاول مرة أخرى.' });
    return;
  }

  const environmentReason = previewAdminBootstrapReason(false);
  if (environmentReason === 'production_disabled' || environmentReason === 'preview_only') {
    res.status(404).json({ error: 'استعادة الحساب متاحة في معاينة Replit فقط.' });
    return;
  }
  if (environmentReason === 'database_unavailable' || environmentReason === 'bootstrap_secret_missing') {
    res.status(503).json({ error: 'إعداد الاستعادة غير مكتمل في معاينة Replit.' });
    return;
  }

  const parsed = RecoverAdminAccessBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'تحقق من الاسم والبريد واسم المستخدم وكلمة المرور ورمز الإعداد.' });
    return;
  }
  const input = parsed.data;
  if (!matchesAdminBootstrapToken(process.env.ADMIN_BOOTSTRAP_TOKEN, input.bootstrapToken)) {
    res.status(401).json({ error: 'رمز الإعداد غير صحيح.' });
    return;
  }

  try {
    const adminCount = await Admin.countDocuments({});
    if (adminCount !== 1) {
      res.status(409).json({
        error: adminCount > 1
          ? 'يوجد أكثر من حساب إدارة. لم يتم تغيير أي حساب؛ يلزم تحديد الحساب المقصود أولًا.'
          : 'لم يعد هناك حساب إدارة لاستعادته. حدّث الصفحة للتحقق من إعداد أول حساب.',
      });
      return;
    }

    const admin = await Admin.findOne({}).select('-password');
    if (!admin) {
      res.status(409).json({ error: 'تعذر العثور على سجل الإدارة. حدّث الصفحة وحاول مرة أخرى.' });
      return;
    }
    if (admin.bootstrapRecoveryAt || admin.bootstrapSetupCompletedAt) {
      res.status(409).json({ error: 'تمت استعادة هذا الحساب من قبل. استخدم صفحة تسجيل الدخول.' });
      return;
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    const recoveredAdmin = await Admin.findOneAndUpdate(
      {
        _id: admin._id,
        $or: [
          { bootstrapRecoveryAt: { $exists: false } },
          { bootstrapRecoveryAt: null },
        ],
      },
      {
        $set: {
          username: input.username.trim().toLowerCase(),
          email: input.email.trim().toLowerCase(),
          fullName: input.fullName.trim(),
          password: passwordHash,
          isActive: true,
          lastLogin: new Date(),
          bootstrapRecoveryAt: new Date(),
        },
      },
      { returnDocument: 'after', runValidators: true },
    ).select('-password');
    if (!recoveredAdmin) {
      res.status(409).json({ error: 'تمت استعادة هذا الحساب من قبل. استخدم صفحة تسجيل الدخول.' });
      return;
    }

    const adminIdentity = {
      adminId: String(recoveredAdmin._id),
      username: recoveredAdmin.username,
      fullName: recoveredAdmin.fullName,
      role: recoveredAdmin.role,
      permissions: effectiveAdminPermissions(recoveredAdmin),
    };
    (req.session as any).admin = adminIdentity;
    (req.session as any).isAdmin = true;
    (req.session as any).adminId = String(admin._id);
    (req.session as any).adminRole = adminIdentity.role;
    (req.session as any).adminUsername = adminIdentity.username;
    (req.session as any).adminPermissions = adminIdentity.permissions;
    (req.session as any).clientIp = getClientIp(req);

    req.session.save((err) => {
      if (err) {
        req.log.error({ err, adminId: String(recoveredAdmin._id) }, 'Admin credentials were recovered but the session could not be saved');
        res.status(500).json({ error: 'تم تحديث بيانات الدخول. سجّل الدخول من صفحة الإدارة بالبيانات الجديدة.' });
        return;
      }
      res.status(201).json({
        success: true,
        admin: {
          id: String(recoveredAdmin._id),
          username: recoveredAdmin.username,
          fullName: recoveredAdmin.fullName,
          email: recoveredAdmin.email,
          role: String(recoveredAdmin.role),
        },
        adminAccessToken: createAdminAccessToken(adminIdentity),
      });
    });
  } catch (error: any) {
    if (error?.code === 11000) {
      res.status(409).json({ error: 'اسم المستخدم أو البريد الإلكتروني مستخدم لحساب آخر.' });
      return;
    }
    req.log.error({ err: error }, 'Administrator access recovery failed');
    res.status(500).json({ error: 'تعذرت استعادة الدخول. لم يتم استبدال بيانات الدخول بنجاح.' });
  }
});

router.post('/preview-password-reset', async (req: Request, res: Response): Promise<void> => {
  res.setHeader('Cache-Control', 'no-store');
  if (!allowAdminBootstrapAttempt(getClientIp(req) || 'unknown')) {
    res.status(429).json({ error: 'محاولات كثيرة. انتظر 15 دقيقة ثم حاول مرة أخرى.' });
    return;
  }

  const environmentReason = previewAdminRecoveryReason();
  if (environmentReason === 'production_disabled' || environmentReason === 'preview_only') {
    res.status(404).json({ error: 'استعادة كلمة المرور متاحة في معاينة Replit فقط.' });
    return;
  }
  if (environmentReason === 'database_unavailable') {
    res.status(503).json({ error: 'قاعدة بيانات المعاينة غير متاحة.' });
    return;
  }
  if (environmentReason === 'bootstrap_secret_missing') {
    res.status(503).json({ error: 'أضف ADMIN_RECOVERY_TOKEN إلى أسرار Replit قبل استعادة الدخول.' });
    return;
  }

  const recoveryToken = req.body?.recoveryToken;
  const password = req.body?.password;
  if (typeof password !== 'string' || password.length < 14 || password.length > 128) {
    res.status(400).json({ error: 'استخدم كلمة مرور من 14 إلى 128 حرفًا.' });
    return;
  }
  if (typeof recoveryToken !== 'string' ||
      !matchesAdminBootstrapToken(process.env.ADMIN_RECOVERY_TOKEN, recoveryToken)) {
    res.status(401).json({ error: 'رمز الاستعادة غير صحيح.' });
    return;
  }

  try {
    const adminCount = await Admin.countDocuments({});
    if (adminCount !== 1) {
      res.status(409).json({
        error: adminCount > 1
          ? 'يوجد أكثر من حساب إدارة. لم يتم تغيير أي حساب.'
          : 'لا يوجد حساب إدارة لاستعادته.',
      });
      return;
    }

    const admin = await Admin.findOne({}).select('-password');
    if (!admin) {
      res.status(409).json({ error: 'تعذر العثور على حساب الإدارة.' });
      return;
    }
    if (admin.previewRecoveryAt) {
      res.status(409).json({ error: 'استُخدمت استعادة المعاينة لمرة واحدة بالفعل.' });
      return;
    }
    if (!admin.isActive) {
      res.status(403).json({ error: 'حساب الإدارة موقوف؛ لم يتم تفعيله أو تغييره.' });
      return;
    }

    const recoveredAdmin = await Admin.findOneAndUpdate(
      { _id: admin._id, previewRecoveryAt: { $exists: false }, isActive: true },
      {
        $set: {
          password: await bcrypt.hash(password, 12),
          previewRecoveryAt: new Date(),
        },
      },
      { returnDocument: 'after', runValidators: true },
    ).select('-password');
    if (!recoveredAdmin) {
      res.status(409).json({ error: 'استُخدمت استعادة المعاينة بالفعل. حدّث الصفحة.' });
      return;
    }

    const adminIdentity = {
      adminId: String(recoveredAdmin._id),
      username: recoveredAdmin.username,
      fullName: recoveredAdmin.fullName,
      role: recoveredAdmin.role,
      permissions: effectiveAdminPermissions(recoveredAdmin),
    };
    (req.session as any).admin = adminIdentity;
    (req.session as any).isAdmin = true;
    (req.session as any).adminId = String(recoveredAdmin._id);
    (req.session as any).adminRole = adminIdentity.role;
    (req.session as any).adminUsername = adminIdentity.username;
    (req.session as any).adminPermissions = adminIdentity.permissions;
    (req.session as any).clientIp = getClientIp(req);

    req.session.save((err) => {
      if (err) {
        req.log.error({ err, adminId: String(recoveredAdmin._id) }, 'Preview administrator password was reset but session could not be saved');
        res.status(500).json({ error: 'تم تحديث كلمة المرور؛ سجّل الدخول بالبيانات الجديدة.' });
        return;
      }
      res.status(200).json({
        success: true,
        admin: {
          id: String(recoveredAdmin._id),
          username: recoveredAdmin.username,
          email: recoveredAdmin.email,
          role: String(recoveredAdmin.role),
        },
        adminAccessToken: createAdminAccessToken(adminIdentity),
      });
    });
  } catch (error: any) {
    req.log.error({ err: error }, 'Preview administrator password reset failed');
    res.status(500).json({ error: 'تعذرت استعادة كلمة المرور؛ لم يتم تغيير بيانات الحساب الأخرى.' });
  }
});

router.post('/login', async (req: Request, res: Response) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'اسم المستخدم وكلمة المرور مطلوبان' });
    }

    if (!process.env.MONGODB_URI) {
      return res.status(503).json({
        error: 'تسجيل الأدمن الحقيقي غير متاح حاليًا لأن قاعدة البيانات غير متصلة',
        code: 'ADMIN_DATABASE_NOT_CONFIGURED',
      });
    }

    const admin = await mongoStorage.getAdminByUsername(username);

    if (!admin) {
      return res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
    }

    const isValid = await bcrypt.compare(password, admin.password);
    if (!isValid) {
      return res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
    }

    if (!admin.isActive) {
      return res.status(403).json({ error: 'هذا الحساب معطل' });
    }

    await mongoStorage.updateAdminLogin(String(admin._id));

    const adminIdentity = {
      adminId: String(admin._id),
      username: admin.username,
      fullName: admin.fullName,
      role: admin.role,
      permissions: effectiveAdminPermissions(admin),
    };
    (req.session as any).admin = adminIdentity;
    (req.session as any).isAdmin = true;
    (req.session as any).adminId = String(admin._id);
    (req.session as any).adminRole = adminIdentity.role;
    (req.session as any).adminUsername = adminIdentity.username;
    (req.session as any).adminPermissions = adminIdentity.permissions;
    (req.session as any).clientIp = getClientIp(req);

    req.session.save((err) => {
      if (err) {
        console.error('Admin session save error:', err);
        return res.status(500).json({ error: 'خطأ في حفظ الجلسة' });
      }
      res.json({
        success: true,
        admin: {
          id: String(admin._id),
          username: admin.username,
          fullName: admin.fullName,
          role: admin.role,
        },
        adminAccessToken: createAdminAccessToken(adminIdentity),
      });
    });
  } catch (error) {
    console.error('Admin login error:', error);
    res.status(500).json({ error: 'حدث خطأ في تسجيل الدخول' });
  }
});

router.post('/logout', (req: Request, res: Response) => {
  req.session.destroy((error) => {
    if (error) {
      console.error('[Admin] logout error:', error);
      return res.status(500).json({ error: 'تعذر تسجيل الخروج' });
    }

    res.clearCookie('__Host-qodratak.sid', { path: '/' });
    res.clearCookie('qodratak.sid', { path: '/' });
    return res.json({ success: true });
  });
});

router.get('/session', requireAdminAuth, (req: Request, res: Response) => {
  res.json({
    authenticated: true,
    admin: (req.session as any).admin,
  });
});

// ── LEARNING TAXONOMY: CONTROLLED REVIEW FOUNDATION ───────────────────────
const taxonomyNodeTypes = new Set(['PROGRAM', 'SUBJECT', 'TOPIC', 'SKILL', 'SUBSKILL', 'CONCEPT']);
const taxonomyNodeStatuses = new Set(['DRAFT', 'REVIEW', 'APPROVED', 'REJECTED']);
const mappingConfidences = new Set(['HIGH', 'MEDIUM', 'LOW']);

function normalizeTaxonomyEvidence(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      const record = item && typeof item === 'object' ? item as Record<string, unknown> : {};
      const source = String(record.source ?? '').trim();
      const detail = String(record.evidence ?? '').trim();
      const confidence = String(record.confidence ?? '').trim().toUpperCase();
      if (!source || !detail || !mappingConfidences.has(confidence)) return null;
      return { source, evidence: detail, confidence };
    })
    .filter((item): item is { source: string; evidence: string; confidence: string } => item !== null);
}

function taxonomyNodePayload(body: Record<string, unknown>, creating: boolean) {
  const code = String(body.code ?? '').trim();
  const name = String(body.name ?? '').trim();
  const nameAr = String(body.nameAr ?? '').trim();
  const type = String(body.type ?? '').trim().toUpperCase();
  const program = String(body.program ?? '').trim();
  const source = String(body.source ?? '').trim();
  const evidence = normalizeTaxonomyEvidence(body.evidence);
  const status = String(body.status ?? (creating ? 'REVIEW' : '')).trim().toUpperCase();

  if (creating && (!code || !name || !nameAr || !type || !program || !source)) {
    return { error: 'code وname وnameAr وtype وprogram وsource مطلوبة' };
  }
  if (type && !taxonomyNodeTypes.has(type)) return { error: 'نوع عقدة taxonomy غير صالح' };
  if (program && !['qudrat', 'tahsili'].includes(program)) return { error: 'البرنامج يجب أن يكون qudrat أو tahsili' };
  if (status && !taxonomyNodeStatuses.has(status)) return { error: 'حالة taxonomy غير صالحة' };
  if (creating && status === 'APPROVED') return { error: 'لا يمكن إنشاء عقدة معتمدة مباشرة؛ أنشئها للمراجعة أولاً' };
  if (evidence.length === 0) return { error: 'دليل واحد على الأقل مطلوب لكل عقدة' };

  return {
    payload: {
      ...(code ? { code } : {}),
      ...(name ? { name } : {}),
      ...(nameAr ? { nameAr } : {}),
      ...(type ? { type } : {}),
      ...(program ? { program } : {}),
      ...(body.subject !== undefined ? { subject: String(body.subject).trim() } : {}),
      ...(body.parentId !== undefined ? { parentId: String(body.parentId).trim() } : {}),
      ...(body.source !== undefined ? { source } : {}),
      ...(body.aliases !== undefined && Array.isArray(body.aliases)
        ? { aliases: Array.from(new Set(body.aliases.map(String).map((alias) => alias.trim()).filter(Boolean))) }
        : {}),
      evidence,
      ...(status ? { status } : {}),
    },
  };
}

router.get('/learning-taxonomy/controlled-set', requireAdminAuth, (_req: Request, res: Response) => {
  const mappings = buildControlledSampleMappings();
  res.json({
    version: CONTROLLED_TAXONOMY_VERSION,
    persisted: false,
    nodes: CONTROLLED_TAXONOMY_NODES,
    sample: mappings,
    counts: {
      proposed: CONTROLLED_TAXONOMY_NODES.length,
      approved: CONTROLLED_TAXONOMY_NODES.filter((node) => node.status === 'APPROVED').length,
      review: CONTROLLED_TAXONOMY_NODES.filter((node) => node.status === 'REVIEW').length,
      sampleQuestions: mappings.length,
      mappedQuestions: mappings.filter((mapping) => mapping.mappingStatus !== 'unmapped').length,
      needsReviewQuestions: mappings.filter((mapping) => mapping.reviewStatus === 'REVIEW').length,
    },
  });
});

router.get('/learning-taxonomy/nodes', requireAdminAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const status = req.query.status ? String(req.query.status).trim().toUpperCase() : undefined;
    const query = status && taxonomyNodeStatuses.has(status) ? { status } : {};
    const nodes = await LearningContentNode.find(query as any).sort({ code: 1 }).limit(500).lean();
    res.json({ nodes });
  } catch (error) {
    console.error('[Learning Taxonomy] list nodes error:', error);
    res.status(500).json({ error: 'تعذر تحميل عقد taxonomy' });
  }
});

router.post('/learning-taxonomy/nodes', requireAdminAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const result = taxonomyNodePayload(req.body ?? {}, true);
    if ('error' in result) {
      res.status(400).json(result);
      return;
    }
    const node = await LearningContentNode.create(result.payload as any);
    res.status(201).json({ node });
  } catch (error: any) {
    if (error?.code === 11000) {
      res.status(409).json({ error: 'code مستخدم مسبقًا' });
      return;
    }
    console.error('[Learning Taxonomy] create node error:', error);
    res.status(500).json({ error: 'تعذر إنشاء عقدة taxonomy' });
  }
});

router.patch('/learning-taxonomy/nodes/:id/review', requireAdminAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const nodeId = String(req.params.id);
    if (!mongoose.Types.ObjectId.isValid(nodeId)) {
      res.status(400).json({ error: 'معرّف عقدة taxonomy غير صالح' });
      return;
    }
    const result = taxonomyNodePayload(req.body ?? {}, false);
    if ('error' in result) {
      res.status(400).json(result);
      return;
    }
    const update = {
      ...result.payload,
      reviewedBy: String((req as any).session?.admin?.adminId ?? (req as any).session?.adminId ?? 'admin'),
      reviewedAt: new Date(),
    };
    const node = await LearningContentNode.findByIdAndUpdate(nodeId, update as any, {
      new: true,
      runValidators: true,
    }).lean();
    if (!node) {
      res.status(404).json({ error: 'عقدة taxonomy غير موجودة' });
      return;
    }
    res.json({ node });
  } catch (error) {
    console.error('[Learning Taxonomy] review node error:', error);
    res.status(500).json({ error: 'تعذر تحديث مراجعة عقدة taxonomy' });
  }
});

router.get('/learning-taxonomy/mappings', requireAdminAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const reviewStatus = req.query.reviewStatus
      ? String(req.query.reviewStatus).trim().toUpperCase()
      : undefined;
    const query = reviewStatus && taxonomyNodeStatuses.has(reviewStatus) ? { reviewStatus } : {};
    const mappings = await QuestionLearningMap.find(query as any).sort({ createdAt: -1 }).limit(500).lean();
    res.json({ mappings });
  } catch (error) {
    console.error('[Learning Taxonomy] list mappings error:', error);
    res.status(500).json({ error: 'تعذر تحميل مراجعات الأسئلة' });
  }
});

router.post('/learning-taxonomy/mappings', requireAdminAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const body = req.body ?? {};
    const sourceType = String(body.sourceType ?? '').trim();
    const sourceKey = String(body.sourceKey ?? '').trim();
    const source = String(body.source ?? '').trim();
    const confidence = String(body.confidence ?? '').trim().toUpperCase();
    if (!['mongo_question', 'mongo_tahsili_question', 'postgres_question', 'legacy_json'].includes(sourceType)
      || !sourceKey || !source || !mappingConfidences.has(confidence)) {
      res.status(400).json({ error: 'sourceType وsourceKey وsource وconfidence مطلوبة وصحيحة' });
      return;
    }
    const mapping = await QuestionLearningMap.create({
      sourceType,
      sourceKey,
      questionId: body.questionId,
      taxonomy: body.taxonomy && typeof body.taxonomy === 'object' ? body.taxonomy : {},
      difficulty: body.difficulty,
      prerequisites: [],
      status: 'needs_review',
      reviewStatus: 'REVIEW',
      confidence,
      reviewReasons: Array.isArray(body.reviewReasons) ? body.reviewReasons.map(String) : ['created_for_review'],
      evidence: normalizeTaxonomyEvidence(body.evidence),
      mappingVersion: String(body.mappingVersion ?? CONTROLLED_TAXONOMY_VERSION),
    } as any);
    res.status(201).json({ mapping });
  } catch (error: any) {
    if (error?.code === 11000) {
      res.status(409).json({ error: 'هذا السؤال لديه mapping مسجل مسبقًا' });
      return;
    }
    console.error('[Learning Taxonomy] create mapping error:', error);
    res.status(500).json({ error: 'تعذر إنشاء mapping للمراجعة' });
  }
});

router.patch('/learning-taxonomy/mappings/:id/review', requireAdminAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const mappingId = String(req.params.id);
    if (!mongoose.Types.ObjectId.isValid(mappingId)) {
      res.status(400).json({ error: 'معرّف mapping غير صالح' });
      return;
    }
    const reviewStatus = String(req.body?.reviewStatus ?? '').trim().toUpperCase();
    if (!taxonomyNodeStatuses.has(reviewStatus)) {
      res.status(400).json({ error: 'حالة المراجعة غير صالحة' });
      return;
    }
    const confidence = req.body?.confidence === undefined
      ? undefined
      : String(req.body.confidence).trim().toUpperCase();
    if (confidence !== undefined && !mappingConfidences.has(confidence)) {
      res.status(400).json({ error: 'درجة الثقة غير صالحة' });
      return;
    }
    const update = {
      reviewStatus,
      ...(confidence ? { confidence } : {}),
      ...(req.body?.taxonomy && typeof req.body.taxonomy === 'object' ? { taxonomy: req.body.taxonomy } : {}),
      ...(req.body?.evidence !== undefined ? { evidence: normalizeTaxonomyEvidence(req.body.evidence) } : {}),
      ...(reviewStatus === 'APPROVED' ? { status: 'mapped' } : {}),
      ...(reviewStatus === 'REJECTED' ? { status: 'unmapped' } : {}),
      reviewedBy: String((req as any).session?.admin?.adminId ?? (req as any).session?.adminId ?? 'admin'),
      reviewedAt: new Date(),
    };
    const mapping = await QuestionLearningMap.findByIdAndUpdate(mappingId, update as any, {
      new: true,
      runValidators: true,
    }).lean();
    if (!mapping) {
      res.status(404).json({ error: 'mapping غير موجود' });
      return;
    }
    res.json({ mapping });
  } catch (error) {
    console.error('[Learning Taxonomy] review mapping error:', error);
    res.status(500).json({ error: 'تعذر تحديث مراجعة mapping' });
  }
});

// ── STUDENT PRODUCT: FOUNDATION CONTENT & REVIEW MODERATION ───────────────
const studentPrograms = new Set(['qudrat', 'tahsili']);
const foundationFields = ['program', 'title', 'description', 'videoUrl', 'thumbnailUrl', 'order', 'published', 'linkedQuizRoute', 'durationMinutes', 'quiz', 'attachments'];

async function streamTahsiliObject(req: Request, res: Response, objectKey: string, filename?: string): Promise<void> {
  const upstream = await fetchR2VerbalObject(objectKey, {
    method: 'GET',
    range: typeof req.headers.range === 'string' ? req.headers.range : undefined,
  });
  if (!upstream.ok && upstream.status !== 206) {
    res.status(upstream.status === 404 ? 404 : 502).json({ error: 'ملف المصدر غير متاح حاليًا' });
    return;
  }
  res.status(upstream.status);
  for (const header of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag']) {
    const value = upstream.headers.get(header);
    if (value) res.setHeader(header, value);
  }
  res.setHeader('Cache-Control', 'private, no-store');
  if (filename) res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(filename)}`);
  if (!upstream.body) {
    res.end();
    return;
  }
  Readable.fromWeb(upstream.body as any).pipe(res);
}

router.get('/tahsili/sources', requireAdminAuth, async (_req: Request, res: Response) => {
  try {
    const counts = await TahsiliQuestionDraft.aggregate([
      {
        $group: {
          _id: '$sourceId',
          total: { $sum: 1 },
          pending: { $sum: { $cond: [{ $eq: ['$status', 'pending_review'] }, 1, 0] } },
        },
      },
    ]);
    const countsBySource = new Map(counts.map((item: any) => [item._id, item]));
    res.json({
      playlists: TAHSILI_PLAYLIST_REFERENCES,
      sources: TAHSILI_SOURCE_CATALOG.map(({ objectKey, ...source }) => {
        const count = countsBySource.get(source.id) as { total?: number; pending?: number } | undefined;
        return {
          ...source,
          fileUrl: `/api/admin/tahsili/sources/${source.id}/file`,
          reviewDraftCount: count?.total || 0,
          pendingReviewCount: count?.pending || 0,
        };
      }),
      totalPages: TAHSILI_SOURCE_CATALOG.reduce((sum, source) => sum + source.pages, 0),
      totalBytes: TAHSILI_SOURCE_CATALOG.reduce((sum, source) => sum + source.bytes, 0),
    });
  } catch (error) {
    console.error('[Tahsili Sources] catalog error:', error);
    res.status(503).json({ error: 'تعذر تحميل مكتبة مصادر التحصيلي' });
  }
});

router.get('/tahsili/sources/:sourceId/file', requireAdminAuth, async (req: Request, res: Response) => {
  const source = TAHSILI_SOURCE_CATALOG.find((item) => item.id === String(req.params.sourceId));
  if (!source) return res.status(404).json({ error: 'مصدر التحصيلي غير موجود' });
  try {
    await streamTahsiliObject(req, res, source.objectKey, source.originalName);
  } catch (error) {
    console.error('[Tahsili Sources] file stream error:', error);
    if (!res.headersSent) res.status(503).json({ error: 'تعذر فتح ملف المصدر من التخزين الدائم' });
  }
});

router.get('/tahsili/question-drafts', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const requestedStatus = String(req.query.status || 'pending_review');
    if (!['pending_review', 'approved', 'rejected', 'all'].includes(requestedStatus)) {
      return res.status(400).json({ error: 'حالة المراجعة غير صالحة' });
    }
    const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(String(req.query.limit || '20'), 10) || 20));
    const query: Record<string, unknown> = {};
    if (requestedStatus !== 'all') query.status = requestedStatus;
    const subject = String(req.query.subject || '').trim();
    if (subject && ['رياضيات', 'فيزياء', 'كيمياء', 'أحياء', 'علم الأرض'].includes(subject)) {
      query.subject = subject;
    }
    const [total, drafts, counts] = await Promise.all([
      TahsiliQuestionDraft.countDocuments(query),
      TahsiliQuestionDraft.find(query)
        .sort({ sourceId: 1, sourcePage: 1, sourceBlockIndex: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      TahsiliQuestionDraft.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    ]);
    res.json({
      drafts: drafts.map((draft: any) => ({
        ...draft,
        sourceImageUrl: draft.sourceImageObjectKey
          ? `/api/admin/tahsili/question-drafts/${draft._id}/source-image`
          : null,
        sourcePdfUrl: `/api/admin/tahsili/sources/${draft.sourceId}/file#page=${draft.sourcePage}`,
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      counts: Object.fromEntries(counts.map((item: any) => [item._id, item.count])),
    });
  } catch (error) {
    console.error('[Tahsili Review] list drafts error:', error);
    res.status(503).json({ error: 'تعذر تحميل مراجعة أسئلة التحصيلي' });
  }
});

router.get('/tahsili/question-drafts/:id/source-image', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'معرّف السؤال غير صالح' });
    }
    const draft = await TahsiliQuestionDraft.findById(req.params.id).select('sourceImageObjectKey').lean();
    if (!draft?.sourceImageObjectKey) return res.status(404).json({ error: 'صورة السؤال غير موجودة' });
    await streamTahsiliObject(req, res, draft.sourceImageObjectKey);
  } catch (error) {
    console.error('[Tahsili Review] source image error:', error);
    if (!res.headersSent) res.status(503).json({ error: 'تعذر تحميل صورة السؤال' });
  }
});

const tahsiliQuestionImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
}).single('file');

router.post(
  '/tahsili/question-drafts/:id/source-image',
  requireAdminAuth,
  (req, res, next) => {
    tahsiliQuestionImageUpload(req, res, (error) => {
      if (error) {
        return res.status(400).json({
          error: error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE'
            ? 'حجم صورة السؤال يتجاوز 5 ميغابايت'
            : 'تعذر استقبال صورة السؤال',
        });
      }
      next();
    });
  },
  async (req: Request, res: Response) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ error: 'معرّف السؤال غير صالح' });
      }
      const file = (req as any).file as Express.Multer.File | undefined;
      if (!file) return res.status(400).json({ error: 'اختر صورة بصيغة PNG أو JPEG أو WebP' });
      const extensions: Record<string, string> = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
      };
      const extension = extensions[file.mimetype];
      if (!extension || !file.buffer?.length) {
        return res.status(400).json({ error: 'صيغة الصورة غير مدعومة؛ استخدم PNG أو JPEG أو WebP' });
      }
      const isJpeg = file.buffer[0] === 0xff && file.buffer[1] === 0xd8 && file.buffer[2] === 0xff;
      const isPng = file.buffer.length >= 8 && file.buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
      const isWebp = file.buffer.length >= 12 && file.buffer.toString('ascii', 0, 4) === 'RIFF' && file.buffer.toString('ascii', 8, 12) === 'WEBP';
      if ((file.mimetype === 'image/jpeg' && !isJpeg) ||
          (file.mimetype === 'image/png' && !isPng) ||
          (file.mimetype === 'image/webp' && !isWebp)) {
        return res.status(400).json({ error: 'محتوى الملف لا يطابق صيغة الصورة المحددة' });
      }
      const draft = await TahsiliQuestionDraft.findById(req.params.id);
      if (!draft) return res.status(404).json({ error: 'مسودة السؤال غير موجودة' });

      const objectKey = `tahsili/question-images/reviewed/${draft._id}.${extension}`;
      await writeR2Object(objectKey, file.buffer, file.mimetype);
      const verification = await fetchR2VerbalObject(objectKey, { method: 'HEAD' });
      if (!verification.ok || Number(verification.headers.get('content-length') || 0) !== file.buffer.length) {
        return res.status(503).json({ error: 'تعذر التحقق من حفظ صورة السؤال في التخزين الدائم' });
      }

      draft.sourceImageObjectKey = objectKey;
      draft.requiresImage = true;
      await draft.save();
      res.json({ sourceImageUrl: `/api/admin/tahsili/question-drafts/${draft._id}/source-image` });
    } catch (error) {
      console.error('[Tahsili Review] source image upload error:', error);
      res.status(503).json({ error: 'تعذر حفظ صورة السؤال في التخزين الدائم' });
    }
  },
);

router.patch('/tahsili/question-drafts/:id/review', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'معرّف السؤال غير صالح' });
    }
    const draft = await TahsiliQuestionDraft.findById(req.params.id);
    if (!draft) return res.status(404).json({ error: 'السؤال المراد مراجعته غير موجود' });

    const body = req.body || {};
    const status = String(body.status || '');
    if (!['pending_review', 'approved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'اختر اعتماد السؤال أو إعادته للمراجعة أو رفضه' });
    }
    const text = String(body.text ?? draft.text).trim();
    const options = Array.isArray(body.options)
      ? body.options.map((option: unknown) => String(option).trim())
      : draft.options;
    const subjectValue = String(body.subject ?? draft.subject).trim();
    const allowedSubjects = ['رياضيات', 'فيزياء', 'كيمياء', 'أحياء', 'علم الأرض', 'مختلط'] as const;
    const subject = subjectValue as TahsiliDraftSubject;
    const subcategory = String(body.subcategory ?? draft.subcategory).trim() || 'عام';
    const topic = String(body.topic ?? draft.topic ?? subcategory).trim() || subcategory;
    const difficulty = String(body.difficulty ?? draft.difficulty);
    const explanation = String(body.explanation ?? draft.explanation ?? '').trim();
    const reviewerNotes = String(body.reviewerNotes ?? draft.reviewerNotes ?? '').trim();
    const requiresImage = body.requiresImage === undefined ? Boolean(draft.requiresImage) : body.requiresImage === true;
    if (status !== 'rejected' && (text.length < 8 || text.length > 5000 || options.length !== 4 || options.some((option: string) => !option || option.length > 1000))) {
      return res.status(400).json({ error: 'راجع نص السؤال والخيارات الأربعة قبل الحفظ' });
    }
    if (status !== 'rejected' && !['beginner', 'intermediate', 'advanced'].includes(difficulty)) {
      return res.status(400).json({ error: 'مستوى الصعوبة غير صالح' });
    }
    if (status !== 'rejected' && !(allowedSubjects as readonly string[]).includes(subjectValue)) {
      return res.status(400).json({ error: 'اختر مادة صالحة للسؤال' });
    }
    if (reviewerNotes.length > 2000) return res.status(400).json({ error: 'ملاحظة المراجع طويلة جدًا' });

    const adminId = String((req as any).session?.admin?.adminId ?? (req as any).session?.adminId ?? 'admin');
    if (status === 'approved') {
      if (subject === 'مختلط') {
        return res.status(400).json({ error: 'صنّف السؤال إلى مادته قبل اعتماده' });
      }
      const correctOptionIndex = Number(body.correctOptionIndex);
      if (!Number.isInteger(correctOptionIndex) || correctOptionIndex < 0 || correctOptionIndex > 3) {
        return res.status(400).json({ error: 'حدد الإجابة الصحيحة بعد مطابقتها مع المصدر' });
      }
      if (explanation.length < 12 || explanation.length > 5000) {
        return res.status(400).json({ error: 'أضف شرحًا واضحًا من المصدر قبل اعتماد السؤال' });
      }
      if (requiresImage && !draft.sourceImageObjectKey) {
        return res.status(400).json({ error: 'لا يمكن اعتماد السؤال دون صورة المصدر الأصلية' });
      }

      const namespacedSourceQuestionNumber =
        draft.sourceOrdinal * 100_000 + draft.sourcePage * 100 + draft.sourceBlockIndex;
      await TahsiliQuestion.findOneAndUpdate(
        { sourceKey: draft.sourceKey },
        {
          $set: {
            questionId: draft.questionId,
            sourceId: draft.sourceId,
            sourceKey: draft.sourceKey,
            sourceOrdinal: draft.sourceOrdinal,
            subject,
            subcategory,
            text,
            options,
            correctOptionIndex,
            difficulty,
            topic,
            explanation,
            sourcePage: draft.sourcePage,
            sourceQuestionNumber: namespacedSourceQuestionNumber,
            printedQuestionNumber: draft.sourceQuestionNumber,
            sourceBlockIndex: draft.sourceBlockIndex,
            ...(requiresImage && draft.sourceImageObjectKey ? { sourceImageObjectKey: draft.sourceImageObjectKey } : {}),
            sourceBook: draft.sourceBook,
            answerConfidence: 'verified',
            reviewedBy: adminId,
            reviewedAt: new Date(),
            updatedAt: new Date(),
          },
          $setOnInsert: { createdAt: new Date() },
        },
        { upsert: true, new: true, runValidators: true },
      );
    }

    draft.status = status as any;
    if (status !== 'rejected') {
      draft.subject = subject;
      draft.text = text;
      draft.options = options;
      draft.subcategory = subcategory;
      draft.topic = topic;
      draft.difficulty = difficulty as any;
      draft.explanation = explanation || undefined;
      draft.requiresImage = requiresImage;
    }
    draft.reviewerNotes = reviewerNotes || undefined;
    draft.reviewedBy = adminId;
    draft.reviewedAt = new Date();
    draft.publishedQuestionId = status === 'approved' ? draft.questionId : undefined;
    await draft.save();
    res.json({ draft });
  } catch (error: any) {
    if (error?.code === 11000) {
      return res.status(409).json({ error: 'تعذر نشر السؤال بسبب تعارض مع سؤال موجود؛ راجع المصدر قبل المتابعة' });
    }
    console.error('[Tahsili Review] save review error:', error);
    res.status(503).json({ error: 'تعذر حفظ مراجعة السؤال' });
  }
});

function contentPayload(body: Record<string, unknown>, creating = false) {
  const payload: Record<string, unknown> = {};
  for (const field of foundationFields) {
    if (body[field] !== undefined) payload[field] = body[field];
  }
  if (creating && (!payload.program || !payload.title || !payload.description || payload.order === undefined)) {
    return { error: 'البرنامج والعنوان والوصف والترتيب مطلوبة' };
  }
  if (payload.program !== undefined && !studentPrograms.has(String(payload.program))) {
    return { error: 'البرنامج المدعوم هو qudrat أو tahsili فقط' };
  }
  if (payload.order !== undefined && (!Number.isInteger(Number(payload.order)) || Number(payload.order) < 0)) {
    return { error: 'الترتيب يجب أن يكون رقماً صحيحاً موجباً أو صفراً' };
  }
  if (payload.durationMinutes !== undefined && (!Number.isFinite(Number(payload.durationMinutes)) || Number(payload.durationMinutes) < 0)) {
    return { error: 'مدة المحتوى غير صالحة' };
  }
  if (payload.published !== undefined && typeof payload.published !== 'boolean') {
    return { error: 'حالة النشر غير صالحة' };
  }
  if (payload.attachments !== undefined) {
    if (!Array.isArray(payload.attachments) || payload.attachments.length > 10) {
      return { error: 'مرفقات الدرس غير صالحة أو تتجاوز 10 ملفات' };
    }
    payload.attachments = payload.attachments.map((attachment) => {
      const item = attachment as Record<string, unknown>;
      return {
        id: String(item.id || '').trim(),
        type: 'pdf',
        title: String(item.title || '').trim(),
        url: String(item.url || '').trim(),
        originalName: String(item.originalName || '').trim(),
        contentType: 'application/pdf',
        ...(item.bytes === undefined ? {} : { bytes: Number(item.bytes) }),
      };
    });
    const invalidAttachment = (payload.attachments as Array<Record<string, unknown>>).some((attachment) =>
      !attachment.id || !attachment.title || !attachment.url || !attachment.originalName ||
      (attachment.bytes !== undefined && (!Number.isFinite(Number(attachment.bytes)) || Number(attachment.bytes) < 0)),
    );
    if (invalidAttachment) return { error: 'بيانات مرفق PDF غير صالحة' };
  }
  if (payload.quiz !== undefined && payload.quiz !== null) {
    const quiz = payload.quiz as Record<string, unknown>;
    const questionIds = Array.isArray(quiz.questionIds)
      ? Array.from(new Set(quiz.questionIds.map(String).map(id => id.trim()).filter(Boolean)))
      : [];
    const passingScore = Number(quiz.passingScore ?? 60);
    const timeLimitMinutes = quiz.timeLimitMinutes === undefined || quiz.timeLimitMinutes === null || quiz.timeLimitMinutes === ''
      ? undefined
      : Number(quiz.timeLimitMinutes);
    if (!String(quiz.title || '').trim() || questionIds.length === 0) {
      return { error: 'عنوان الاختبار وسؤال واحد على الأقل مطلوبان' };
    }
    if (questionIds.length > 50 || questionIds.some(id => !mongoose.Types.ObjectId.isValid(id))) {
      return { error: 'قائمة أسئلة الاختبار غير صالحة أو تتجاوز 50 سؤالاً' };
    }
    if (!Number.isFinite(passingScore) || passingScore < 0 || passingScore > 100) {
      return { error: 'درجة النجاح يجب أن تكون بين 0 و100' };
    }
    if (timeLimitMinutes !== undefined && (!Number.isInteger(timeLimitMinutes) || timeLimitMinutes < 1 || timeLimitMinutes > 180)) {
      return { error: 'مدة الاختبار يجب أن تكون بين دقيقة و180 دقيقة' };
    }
    payload.quiz = {
      title: String(quiz.title).trim(),
      instructions: String(quiz.instructions || '').trim() || undefined,
      questionIds,
      passingScore,
      timeLimitMinutes,
    };
  }
  return { payload };
}

async function validateFoundationQuiz(payload: Record<string, unknown>) {
  if (!payload.quiz || typeof payload.quiz !== 'object') return null;
  const questionIds = (payload.quiz as { questionIds?: unknown }).questionIds;
  if (!Array.isArray(questionIds) || questionIds.length === 0) return 'يجب اختيار أسئلة الاختبار';
  const count = await Question.countDocuments({ _id: { $in: questionIds } });
  return count === questionIds.length ? null : 'بعض الأسئلة المختارة لم تعد موجودة في بنك الأسئلة';
}

function adminVideoAssetOutput(asset: any) {
  return {
    videoNumber: Number(asset.videoNumber),
    title: String(asset.title || ''),
    originalFilename: String(asset.originalFilename || ''),
    contentType: String(asset.contentType || 'application/octet-stream'),
    sizeBytes: Number(asset.sizeBytes) || 0,
    createdAt: new Date(asset.createdAt).toISOString(),
    streamUrl: `/api/admin/media/videos/${Number(asset.videoNumber)}/stream`,
  };
}

async function hasExpectedAdminVideoContainer(filePath: string, extension: string): Promise<boolean> {
  const handle = await fs.promises.open(filePath, 'r');
  const header = Buffer.alloc(12);
  try {
    const { bytesRead } = await handle.read(header, 0, header.length, 0);
    if (bytesRead < 8) return false;
    if (['.mp4', '.mov', '.m4v'].includes(extension)) {
      return header.toString('ascii', 4, 8) === 'ftyp';
    }
    return ['.webm', '.mkv'].includes(extension) &&
      header.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  } finally {
    await handle.close();
  }
}

function parseAdminVideoUpload(req: Request, res: Response, next: NextFunction) {
  if (!isR2Configured()) {
    res.status(503).json({ error: 'التخزين الدائم للفيديوهات غير مهيأ؛ لم يُحفظ الملف.' });
    return;
  }
  adminVideoFileUpload(req, res, (error) => {
    if (error) {
      const tooLarge = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE';
      res.status(tooLarge ? 413 : 400).json({
        error: tooLarge
          ? 'حجم الفيديو يتجاوز الحد المسموح (1 جيجابايت).'
          : 'تعذر استقبال الفيديو؛ استخدم MP4 أو MOV أو WebM أو MKV.',
      });
      return;
    }
    next();
  });
}

router.get('/media/videos', requireAdminAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
    const limit = Math.min(100, Math.max(1, Math.floor(Number(req.query.limit) || 25)));
    const search = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
    const filter: Record<string, unknown> = {};
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const alternatives: Record<string, unknown>[] = [
        { title: { $regex: escaped, $options: 'i' } },
        { originalFilename: { $regex: escaped, $options: 'i' } },
      ];
      if (/^\d+$/.test(search)) alternatives.push({ videoNumber: Number(search) });
      filter.$or = alternatives;
    }
    const [total, assets] = await Promise.all([
      AdminVideoAsset.countDocuments(filter),
      AdminVideoAsset.find(filter)
        .sort({ videoNumber: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select('videoNumber title originalFilename contentType sizeBytes createdAt')
        .lean(),
    ]);
    res.json({
      items: assets.map(adminVideoAssetOutput),
      total,
      page,
      limit,
    });
  } catch (error) {
    req.log.error({ err: error }, 'Failed to list admin video library');
    res.status(500).json({ error: 'تعذر تحميل مكتبة الفيديوهات.' });
  }
});

router.post('/media/videos', requireAdminAuth, parseAdminVideoUpload, async (req: Request, res: Response): Promise<void> => {
  const file = (req as any).file as Express.Multer.File | undefined;
  if (!file) {
    res.status(400).json({ error: 'اختر ملف فيديو صالحًا أولًا.' });
    return;
  }

  let objectKey = '';
  let assetCreated = false;
  try {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    if (!title || title.length > 160) {
      res.status(400).json({ error: 'اكتب عنوانًا للفيديو لا يتجاوز 160 حرفًا.' });
      return;
    }
    const originalFilename = path.basename(file.originalname.replace(/\\/g, '/')).slice(0, 255);
    const extension = path.extname(originalFilename).toLowerCase();
    const contentType = ADMIN_VIDEO_TYPES[extension];
    if (!contentType || !await hasExpectedAdminVideoContainer(file.path, extension)) {
      res.status(400).json({ error: 'محتوى الملف لا يطابق فيديو مدعومًا؛ استخدم MP4 أو MOV أو WebM أو MKV.' });
      return;
    }

    objectKey = `admin-media/videos/${randomUUID()}${extension}`;
    await writeR2File(objectKey, file.path, contentType, 60 * 60 * 1000);
    const verification = await fetchR2VerbalObject(objectKey, {
      method: 'HEAD',
      signal: AbortSignal.timeout(30_000),
    });
    if (!verification.ok || Number(verification.headers.get('content-length') || 0) !== file.size) {
      throw new Error('تعذر التحقق من اكتمال رفع الفيديو إلى التخزين الدائم.');
    }

    const counter = await AdminVideoCounter.findOneAndUpdate(
      { _id: 'admin-video-library' },
      { $inc: { sequence: 1 } },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
    ).lean();
    const videoNumber = Number(counter?.sequence);
    if (!Number.isSafeInteger(videoNumber) || videoNumber < 1) {
      throw new Error('تعذر إنشاء رقم مرجعي للفيديو.');
    }

    const asset = await AdminVideoAsset.create({
      videoNumber,
      title,
      originalFilename,
      contentType,
      sizeBytes: file.size,
      objectKey,
      uploadedBy: String((req.session as any)?.admin?.adminId || (req.session as any)?.adminId || 'admin'),
    });
    assetCreated = true;
    res.status(201).json(adminVideoAssetOutput(asset));
  } catch (error) {
    req.log.error({ err: error, sizeBytes: file.size }, 'Failed to store admin video');
    if (objectKey && !assetCreated) {
      await writeR2Object(objectKey).catch((cleanupError) => {
        req.log.warn({ err: cleanupError }, 'Could not clean up incomplete admin video upload');
      });
    }
    if (!res.headersSent) res.status(503).json({ error: 'تعذر حفظ الفيديو ورقمه المرجعي؛ لم يُضف إلى المكتبة.' });
  } finally {
    await fs.promises.unlink(file.path).catch(() => undefined);
  }
});

router.get('/media/videos/:videoNumber/stream', requireAdminAuth, async (req: Request, res: Response): Promise<void> => {
  const videoNumber = Number(req.params.videoNumber);
  if (!Number.isSafeInteger(videoNumber) || videoNumber < 1) {
    res.status(400).json({ error: 'رقم الفيديو غير صالح.' });
    return;
  }
  try {
    const asset = await AdminVideoAsset.findOne({ videoNumber }).select('objectKey contentType').lean();
    if (!asset) {
      res.status(404).json({ error: 'الفيديو غير موجود في المكتبة.' });
      return;
    }

    const controller = new AbortController();
    const abort = () => controller.abort();
    res.once('close', abort);
    const timeout = setTimeout(abort, 30_000);
    try {
      const upstream = await fetchR2VerbalObject(asset.objectKey, {
        method: req.method === 'HEAD' ? 'HEAD' : 'GET',
        range: req.get('range'),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (![200, 206, 416].includes(upstream.status)) {
        await upstream.body?.cancel();
        res.status(upstream.status === 404 ? 404 : 502).json({ error: 'الفيديو غير متاح مؤقتًا.' });
        return;
      }
      res.status(upstream.status);
      for (const header of ['content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified']) {
        const value = upstream.headers.get(header);
        if (value) res.setHeader(header, value);
      }
      res.setHeader('Content-Type', asset.contentType);
      res.setHeader('Content-Disposition', `inline; filename="video-${videoNumber}"`);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      if (req.method === 'HEAD' || !upstream.body) {
        await upstream.body?.cancel();
        res.end();
        return;
      }
      const stream = Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]);
      stream.once('error', () => res.destroy());
      res.once('close', () => stream.destroy());
      stream.pipe(res);
    } finally {
      clearTimeout(timeout);
    }
  } catch (error) {
    req.log.error({ err: error, videoNumber }, 'Failed to stream admin video');
    if (!res.headersSent) res.status(502).json({ error: 'تعذر تشغيل الفيديو من التخزين الدائم.' });
  }
});

router.get('/foundation-content', requireAdminAuth, async (_req: Request, res: Response) => {
  try {
    res.json({ content: await FoundationContent.find().sort({ program: 1, order: 1, createdAt: 1 }).lean() });
  } catch (error) {
    console.error('Admin foundation content list error:', error);
    res.status(500).json({ error: 'فشل في جلب المحتوى التأسيسي' });
  }
});

router.get('/foundation-content/questions', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const search = String(req.query.search || '').trim();
    const category = String(req.query.category || '').trim();
    const difficulty = String(req.query.difficulty || '').trim();
    const subcategory = String(req.query.subcategory || '').trim();
    const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '50'), 10) || 50));
    const query: Record<string, unknown> = {};
    if (category && category !== 'all') query.category = category;
    if (difficulty && difficulty !== 'all') query.difficulty = difficulty;
    if (subcategory) query.subcategory = { $regex: subcategory, $options: 'i' };
    if (search) {
      query.$or = [
        { text: { $regex: search, $options: 'i' } },
        { subcategory: { $regex: search, $options: 'i' } },
        { topic: { $regex: search, $options: 'i' } },
      ];
    }
    const [total, questions] = await Promise.all([
      Question.countDocuments(query),
      Question.find(query)
      .sort({ questionId: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select('_id questionId text category subcategory difficulty options correctOptionIndex explanation imageUrl imageUrls')
      .lean(),
    ]);
    res.json({ questions, total, page, limit, totalPages: Math.ceil(total / limit) });
  } catch (error) {
    console.error('Get foundation quiz questions error:', error);
    res.status(500).json({ error: 'فشل في جلب أسئلة الاختبار' });
  }
});

router.post('/foundation-content', requireAdminAuth, async (req: Request, res: Response) => {
  const result = contentPayload(req.body || {}, true);
  if ('error' in result) return res.status(400).json({ error: result.error });
  try {
    const quizError = await validateFoundationQuiz(result.payload);
    if (quizError) return res.status(400).json({ error: quizError });
    const content = await FoundationContent.create(result.payload);
    res.status(201).json({ content });
  } catch (error) {
    console.error('Admin foundation content create error:', error);
    res.status(500).json({ error: 'فشل في إنشاء المحتوى التأسيسي' });
  }
});

router.put('/foundation-content/:id', requireAdminAuth, async (req: Request, res: Response) => {
  const result = contentPayload(req.body || {});
  if ('error' in result) return res.status(400).json({ error: result.error });
  if (!Object.keys(result.payload).length) return res.status(400).json({ error: 'لا توجد بيانات للتحديث' });
  try {
    const quizError = await validateFoundationQuiz(result.payload);
    if (quizError) return res.status(400).json({ error: quizError });
    const content = await FoundationContent.findByIdAndUpdate(req.params.id, { $set: result.payload }, { new: true, runValidators: true });
    if (!content) return res.status(404).json({ error: 'المحتوى غير موجود' });
    res.json({ content });
  } catch (error) {
    res.status(400).json({ error: 'معرف المحتوى أو بياناته غير صالحة' });
  }
});

router.delete('/foundation-content/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const content = await FoundationContent.findByIdAndDelete(req.params.id);
    if (!content) return res.status(404).json({ error: 'المحتوى غير موجود' });
    res.status(204).send();
  } catch {
    res.status(400).json({ error: 'معرف المحتوى غير صالح' });
  }
});

router.get('/platform-reviews', requireAdminAuth, async (_req: Request, res: Response) => {
  try {
    const reviews = await PlatformReview.find().populate('userId', 'fullName username').sort({ createdAt: -1 }).lean();
    res.json({ reviews });
  } catch (error) {
    console.error('Admin reviews list error:', error);
    res.status(500).json({ error: 'فشل في جلب التقييمات' });
  }
});

router.patch('/platform-reviews/:id', requireAdminAuth, async (req: Request, res: Response) => {
  const updates: Record<string, unknown> = {};
  if (req.body?.status !== undefined) {
    if (!['pending', 'approved', 'rejected'].includes(req.body.status)) return res.status(400).json({ error: 'حالة التقييم غير صالحة' });
    updates.status = req.body.status;
  }
  if (req.body?.featured !== undefined) {
    if (typeof req.body.featured !== 'boolean') return res.status(400).json({ error: 'قيمة featured غير صالحة' });
    updates.featured = req.body.featured;
  }
  if (req.body?.adminReply !== undefined) {
    if (typeof req.body.adminReply !== 'string' || req.body.adminReply.length > 2000) return res.status(400).json({ error: 'رد الإدارة غير صالح' });
    updates.adminReply = req.body.adminReply.trim();
  }
  if (!Object.keys(updates).length) return res.status(400).json({ error: 'لا توجد بيانات للتحديث' });
  try {
    const review = await PlatformReview.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true, runValidators: true });
    if (!review) return res.status(404).json({ error: 'التقييم غير موجود' });
    res.json({ review });
  } catch {
    res.status(400).json({ error: 'معرف التقييم غير صالح' });
  }
});

router.delete('/platform-reviews/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const review = await PlatformReview.findByIdAndDelete(req.params.id);
    if (!review) return res.status(404).json({ error: 'التقييم غير موجود' });
    res.status(204).send();
  } catch {
    res.status(400).json({ error: 'معرف التقييم غير صالح' });
  }
});

// ── DASHBOARD ────────────────────────────────────────────────

router.get('/dashboard/stats', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { stats, questionCount } = process.env.MONGODB_URI
      ? {
          stats: await mongoStorage.getDashboardStats(),
          questionCount: await mongoStorage.getQuestionCount(),
        }
      : await getLocalDashboardData();

    res.json({
      totalUsers: stats.users.totalUsers,
      activeUsers: stats.users.activeToday,
      premiumUsers: stats.subscriptions.activeSubscriptions,
      newUsersToday: stats.users.newUsersToday,
      totalQuestions: questionCount.total,
      totalTests: stats.tests.totalTests,
      revenue: stats.subscriptions.revenueThisMonth,
      ...stats,
    });
  } catch (error) {
    console.error('Dashboard stats error:', error);
    res.status(500).json({ error: 'فشل في جلب الإحصائيات' });
  }
});

// ── USERS ────────────────────────────────────────────────────

router.post('/users', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { User } = await import('./mongodb/models');
    const body = req.body || {};
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    if (!username || password.length < 6) {
      return res.status(400).json({ error: 'اسم المستخدم وكلمة المرور (6 أحرف على الأقل) مطلوبان' });
    }
    const allowedRoles = new Set(['student', 'parent', 'teacher', 'institution_admin']);
    const role = allowedRoles.has(String(body.role)) ? String(body.role) : 'student';
    const existing = await User.findOne({
      $or: [
        { username: username.toLowerCase() },
        ...(body.email ? [{ email: String(body.email).trim().toLowerCase() }] : []),
      ],
    }).select('_id');
    if (existing) {
      return res.status(409).json({ error: 'اسم المستخدم أو البريد الإلكتروني مستخدم بالفعل' });
    }

    const created = await mongoStorage.createUser({
      username,
      password,
      fullName: String(body.fullName || '').trim() || undefined,
      email: String(body.email || '').trim().toLowerCase() || undefined,
      phone: String(body.phone || '').trim() || undefined,
      role: role as any,
      institutionId: body.institutionId || undefined,
      isActive: body.isActive !== false,
      isVerified: Boolean(body.isVerified),
      emailVerified: Boolean(body.emailVerified),
      points: Number(body.points) || 0,
      level: Number(body.level) || 1,
    } as any);
    const safeUser = await User.findById(created._id)
      .select('-password -otpCode -otpExpiry -pinHash -totpSecret -recoveryPassphrase -resetPasswordToken -resetPasswordTokenExpiry -pushChallenge -pending2FAUserId -devices -webauthnCredentials')
      .lean();
    res.status(201).json({ success: true, user: safeUser });
  } catch (error) {
    console.error('Create user error:', error);
    if ((error as any)?.code === 11000) {
      return res.status(409).json({ error: 'اسم المستخدم أو البريد الإلكتروني مستخدم بالفعل' });
    }
    res.status(500).json({ error: 'فشل في إنشاء الحساب' });
  }
});

router.get('/users', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const search = String(req.query.search || '').trim();
    const requestedRole = String(req.query.role || 'all').trim();
    const allowedRoles = new Set(['all', 'student', 'parent', 'teacher', 'institution_admin']);
    const role = allowedRoles.has(requestedRole) ? requestedRole : 'all';

    const result = await mongoStorage.getAllUsers(page, limit, search || undefined, role);

    res.json({
      users: result.users,
      total: result.total,
      page,
      totalPages: Math.ceil(result.total / limit),
    });
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ error: 'فشل في جلب المستخدمين' });
  }
});

router.get('/users/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const user = await User.findById(req.params.id)
      .select('-password -otpCode -otpExpiry -pinHash -totpSecret -recoveryPassphrase -resetPasswordToken -resetPasswordTokenExpiry -pushChallenge -pending2FAUserId -devices -webauthnCredentials')
      .lean();
    if (!user) {
      return res.status(404).json({ error: 'المستخدم غير موجود' });
    }

    const subscriptions = await mongoStorage.getUserSubscriptions(req.params.id);
    const testResultsData = await mongoStorage.getUserTestResults(req.params.id, 1, 20);

    res.json({
      user,
      subscriptions,
      testResults: testResultsData.results,
      activities: [],
    });
  } catch (error) {
    console.error('Get user details error:', error);
    res.status(500).json({ error: 'فشل في جلب بيانات المستخدم' });
  }
});

router.put('/users/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { User } = await import('./mongodb/models');
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'معرف المستخدم غير صالح' });
    }
    const existing = await User.findById(req.params.id).select('_id role');
    if (!existing) {
      return res.status(404).json({ error: 'المستخدم غير موجود' });
    }

    const allowedRoles = new Set(['student', 'parent', 'teacher', 'institution_admin']);
    const allowedFields = [
      'username', 'fullName', 'email', 'phone', 'password', 'role', 'institutionId',
      'isActive', 'isVerified', 'emailVerified', 'points', 'level',
      'academicTrack', 'gradeLevel', 'studyGoal', 'targetScore',
      'guardianPhone', 'targetExamDate', 'bio', 'city', 'subscription',
    ];
    const updates: Record<string, unknown> = {};
    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(req.body || {}, field)) {
        updates[field] = req.body[field];
      }
    }
    if (updates.role && !allowedRoles.has(String(updates.role))) {
      return res.status(400).json({ error: 'دور الحساب غير مسموح' });
    }
    if (Object.prototype.hasOwnProperty.call(updates, 'institutionId')) {
      const institutionId = updates.institutionId;
      updates.institutionId = institutionId ? String(institutionId) : undefined;
    }
    if (Object.prototype.hasOwnProperty.call(updates, 'username') && !String(updates.username || '').trim()) {
      return res.status(400).json({ error: 'اسم المستخدم مطلوب' });
    }
    if (Object.prototype.hasOwnProperty.call(updates, 'email')) {
      updates.email = String(updates.email || '').trim().toLowerCase() || undefined;
    }
    if (Object.prototype.hasOwnProperty.call(updates, 'phone')) {
      updates.phone = String(updates.phone || '').trim() || undefined;
    }
    if (Object.prototype.hasOwnProperty.call(updates, 'password')) {
      const password = String(updates.password || '');
      if (!password) {
        delete updates.password;
      } else if (password.length < 6) {
        return res.status(400).json({ error: 'كلمة المرور يجب أن تكون 6 أحرف على الأقل' });
      }
    }

    const updated = await mongoStorage.updateUser(req.params.id, updates as any);
    if (!updated) {
      return res.status(404).json({ error: 'المستخدم غير موجود' });
    }
    const safeUser = await User.findById(updated._id)
      .select('-password -otpCode -otpExpiry -pinHash -totpSecret -recoveryPassphrase -resetPasswordToken -resetPasswordTokenExpiry -pushChallenge -pending2FAUserId -devices -webauthnCredentials')
      .lean();
    res.json({ success: true, user: safeUser });
  } catch (error) {
    console.error('Update user error:', error);
    if ((error as any)?.code === 11000) {
      return res.status(409).json({ error: 'اسم المستخدم أو البريد الإلكتروني مستخدم بالفعل' });
    }
    res.status(500).json({ error: 'فشل في تحديث المستخدم' });
  }
});

router.delete('/users/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { User } = await import('./mongodb/models');
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'معرف المستخدم غير صالح' });
    }
    const currentAdminId = String((req.session as any)?.admin?.adminId || (req.session as any)?.adminId || '');
    if (currentAdminId && currentAdminId === req.params.id) {
      return res.status(400).json({ error: 'لا يمكن حذف حساب المدير المستخدم حاليًا' });
    }
    const result = await User.findByIdAndDelete(req.params.id);
    if (!result) {
      return res.status(404).json({ error: 'المستخدم غير موجود' });
    }
    res.json({ success: true, message: 'تم حذف الحساب مع الاحتفاظ بالسجلات التاريخية المرتبطة به' });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({ error: 'فشل في حذف المستخدم' });
  }
});

// ── SUBSCRIPTIONS ─────────────────────────────────────────────

router.get('/subscriptions', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const status = req.query.status as string;

    const result = await mongoStorage.getAllSubscriptions(page, limit, status);

    res.json({
      subscriptions: result.subscriptions,
      total: result.total,
      page,
      totalPages: Math.ceil(result.total / limit),
    });
  } catch (error) {
    console.error('Get subscriptions error:', error);
    res.status(500).json({ error: 'فشل في جلب الاشتراكات' });
  }
});

router.get('/subscriptions/pending', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const pending = await mongoStorage.getPendingSubscriptions();
    res.json({ subscriptions: pending, total: pending.length });
  } catch (error) {
    res.status(500).json({ error: 'فشل في جلب الاشتراكات المعلقة' });
  }
});

router.post('/subscriptions/:id/approve', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    if (await Subscription.exists({ _id: req.params.id, paymentGateway: 'geidea' })) {
      return res.status(409).json({ error: 'اشتراكات Geidea تُفعّل فقط بعد تأكيد الدفع من البوابة' });
    }
    const adminSession = (req.session as any).admin;
    const sub = await mongoStorage.approveSubscription(req.params.id, adminSession.adminId);
    if (!sub) {
      return res.status(404).json({ error: 'الاشتراك غير موجود' });
    }
    const billedUserId = String(sub.userId);
    const billedUser = mongoose.Types.ObjectId.isValid(billedUserId)
      ? await User.findById(billedUserId).select('fullName username email phone whatsappPhone').lean()
      : await User.findOne({ $or: [
        { legacyId: billedUserId },
        { email: billedUserId.toLowerCase() },
        { username: billedUserId },
      ] }).select('fullName username email phone whatsappPhone').lean();
    if (!sub.billingSnapshot?.name && billedUser) {
      const billingSnapshot = {
        name: String(billedUser.fullName || billedUser.username || 'الطالب'),
        email: String(billedUser.email || ''),
        phone: String(billedUser.whatsappPhone || billedUser.phone || ''),
      };
      await Subscription.updateOne(
        { _id: sub._id, 'billingSnapshot.name': { $exists: false } },
        { $set: { billingSnapshot, currency: sub.currency || 'SAR' } },
      );
      sub.billingSnapshot = billingSnapshot;
    }

    // Update user.json to activate subscription for this user
    try {
      const userId = sub.userId;
      const usersPath = 'attached_assets/user.json';
      const users = JSON.parse(fs.readFileSync(usersPath, 'utf-8'));
      const userIndex = users.findIndex((u: any) => String(u.id) === String(userId) || u.email === String(userId));
      if (userIndex !== -1) {
        const endDate = sub.endDate ? new Date(sub.endDate) : new Date(Date.now() + 30 * 24 * 3600 * 1000);
        users[userIndex].subscription = {
          type: sub.type,
          startDate: sub.startDate ? new Date(sub.startDate).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
          endDate: endDate.toISOString().split('T')[0]
        };
        fs.writeFileSync(usersPath, JSON.stringify(users, null, 2));
      }
    } catch (updateErr) {
      console.error('Error updating user.json after subscription approval:', updateErr);
    }

    // Send approval email
    try {
      const usersPath = 'attached_assets/user.json';
      const users = JSON.parse(fs.readFileSync(usersPath, 'utf-8'));
      const localUser = users.find((u: any) => String(u.id) === String(sub.userId));
      const email = localUser?.email;
      const name = localUser?.name || localUser?.fullName || '';
      if (email) {
        const endDate = sub.endDate ? new Date(sub.endDate) : new Date(Date.now() + 30 * 24 * 3600 * 1000);
        await sendSubscriptionApprovalEmail(email, name, sub.type, endDate);
      }
    } catch (emailErr) {
      console.error('Error sending approval email:', emailErr);
    }
    void notifyAdminSubscription({
      studentName: String((sub.userId as any)?.fullName || (sub.userId as any)?.username || sub.userId),
      plan: sub.type,
      price: sub.price,
      paymentMethod: sub.paymentMethod,
      status: 'active',
    }).catch((error) =>
      console.error('Admin approved-subscription WhatsApp notification failed:', error),
    );
    void notifyStudentSubscriptionActivated({
      userId: String(sub.userId),
      plan: sub.type,
      price: sub.price,
      endDate: sub.endDate,
      invoiceNumber: subscriptionInvoiceNumber(sub),
      invoiceUrl: createSubscriptionInvoiceUrl(sub) || undefined,
    }).catch((error) =>
      console.error('Student approved-subscription WhatsApp notification failed:', error),
    );

    res.json({ success: true, subscription: sub });
  } catch (error) {
    console.error('Approve subscription error:', error);
    res.status(500).json({ error: 'فشل في الموافقة على الاشتراك' });
  }
});

router.post('/subscriptions/:id/reject', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    if (await Subscription.exists({ _id: req.params.id, paymentGateway: 'geidea' })) {
      return res.status(409).json({ error: 'حالة دفع Geidea تُحسم تلقائيًا بعد التحقق من البوابة' });
    }
    const { reason } = req.body;
    const sub = await mongoStorage.rejectSubscription(req.params.id, reason || 'تم الرفض');
    if (!sub) {
      return res.status(404).json({ error: 'الاشتراك غير موجود' });
    }
    res.json({ success: true, subscription: sub });
  } catch (error) {
    res.status(500).json({ error: 'فشل في رفض الاشتراك' });
  }
});

router.post('/subscriptions/upload-receipt', requireAdminAuth, uploadReceipt.single('receipt'), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'لم يتم رفع أي ملف' });
    }
    const receipt = await storeMediaBuffer(req.file.buffer, {
      folder: 'qodratak/subscription-receipts',
      originalName: req.file.originalname,
      contentType: req.file.mimetype,
      legacyDirectory: uploadDir,
      legacyUrlPrefix: '/api/uploads/receipts',
    });
    res.json({ success: true, receiptUrl: receipt.url, receiptMetadata: receipt });
  } catch (error) {
    res.status(mediaErrorStatus(error)).json({
      error: error instanceof Error ? error.message : 'فشل في رفع الملف',
    });
  }
});

// ── QUESTIONS MANAGEMENT ──────────────────────────────────────

router.get('/questions', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 30;
    const category = req.query.category as string;
    const difficulty = req.query.difficulty as string;
    const search = req.query.search as string;

    const query: any = {};
    if (category && category !== 'all') query.category = category;
    if (difficulty && difficulty !== 'all') query.difficulty = difficulty;
    if (search) {
      query.$or = [
        { text: { $regex: search, $options: 'i' } },
        { subcategory: { $regex: search, $options: 'i' } },
      ];
    }

    const total = await Question.countDocuments(query);
    const questions = await Question.find(query)
      .sort({ questionId: 1 })
      .skip((page - 1) * limit)
      .limit(limit);

    res.json({
      questions,
      total,
      page,
      totalPages: Math.ceil(total / limit),
    });
  } catch (error) {
    console.error('Get questions error:', error);
    res.status(500).json({ error: 'فشل في جلب الأسئلة' });
  }
});

router.get('/questions/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const question = await Question.findById(req.params.id);
    if (!question) {
      return res.status(404).json({ error: 'السؤال غير موجود' });
    }
    res.json(question);
  } catch (error) {
    res.status(500).json({ error: 'فشل في جلب السؤال' });
  }
});

router.post('/questions', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const adminSession = (req.session as any).admin;
    const { text, category, subcategory, options, correctOptionIndex, difficulty, explanation, imageUrl, imageUrls, imageOriginalUrl, imageOriginalUrls, imageProcessing, imageProcessings, imageMetadata, imageOriginalMetadata } = req.body;

    if (!text || !category || !options || correctOptionIndex === undefined) {
      return res.status(400).json({ error: 'البيانات الأساسية مطلوبة' });
    }

    const lastQuestion = await Question.findOne().sort({ questionId: -1 });
    const nextId = (lastQuestion?.questionId || 0) + 1;

    const question = await Question.create({
      questionId: nextId,
      text,
      category,
      subcategory: subcategory || 'عام',
      options,
      correctOptionIndex: parseInt(correctOptionIndex),
      difficulty: difficulty || 'intermediate',
      explanation: explanation || '',
      imageUrl: imageUrl || '',
      imageUrls: Array.isArray(imageUrls) ? imageUrls : imageUrl ? [imageUrl] : [],
      imageOriginalUrl: imageOriginalUrl || undefined,
      imageOriginalUrls: Array.isArray(imageOriginalUrls) ? imageOriginalUrls : imageOriginalUrl ? [imageOriginalUrl] : [],
      imageMetadata: imageMetadata || undefined,
      imageOriginalMetadata: imageOriginalMetadata || undefined,
      imageProcessing: imageProcessing || undefined,
      imageProcessings: Array.isArray(imageProcessings) ? imageProcessings : imageProcessing ? [imageProcessing] : [],
      createdBy: adminSession.username,
      createdAt: new Date(),
    });

    res.status(201).json({ success: true, question });
  } catch (error) {
    console.error('Create question error:', error);
    res.status(500).json({ error: 'فشل في إنشاء السؤال' });
  }
});

router.put('/questions/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { text, category, subcategory, options, correctOptionIndex, difficulty, explanation, imageUrl, imageUrls, imageOriginalUrl, imageOriginalUrls, imageProcessing, imageProcessings, imageMetadata, imageOriginalMetadata } = req.body;

    const updated = await Question.findByIdAndUpdate(
      req.params.id,
      {
        ...(text && { text }),
        ...(category && { category }),
        ...(subcategory && { subcategory }),
        ...(options && { options }),
        ...(correctOptionIndex !== undefined && { correctOptionIndex: parseInt(correctOptionIndex) }),
        ...(difficulty && { difficulty }),
        ...(explanation !== undefined && { explanation }),
        ...(imageUrl !== undefined && { imageUrl }),
        ...(imageUrls !== undefined && { imageUrls: Array.isArray(imageUrls) ? imageUrls : [] }),
        ...(imageOriginalUrl !== undefined && { imageOriginalUrl }),
        ...(imageOriginalUrls !== undefined && { imageOriginalUrls: Array.isArray(imageOriginalUrls) ? imageOriginalUrls : [] }),
        ...(imageMetadata !== undefined && { imageMetadata }),
        ...(imageOriginalMetadata !== undefined && { imageOriginalMetadata }),
        ...(imageProcessing !== undefined && { imageProcessing }),
        ...(imageProcessings !== undefined && { imageProcessings: Array.isArray(imageProcessings) ? imageProcessings : [] }),
        updatedAt: new Date(),
      },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ error: 'السؤال غير موجود' });
    }

    res.json({ success: true, question: updated });
  } catch (error) {
    console.error('Update question error:', error);
    res.status(500).json({ error: 'فشل في تحديث السؤال' });
  }
});

router.delete('/questions/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const result = await Question.findByIdAndDelete(req.params.id);
    if (!result) {
      return res.status(404).json({ error: 'السؤال غير موجود' });
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'فشل في حذف السؤال' });
  }
});

router.post('/questions/:id/image', requireAdminAuth, uploadQuestionImage.single('image'), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'لم يتم رفع أي صورة' });
    }

    const processed = await storeQuestionImage(req.file.buffer, req.file.originalname);

    const updated = await Question.findByIdAndUpdate(
      req.params.id,
      {
        imageUrl: processed.imageUrl,
        imageUrls: [processed.imageUrl],
        imageOriginalUrl: processed.originalUrl,
        imageOriginalUrls: [processed.originalUrl],
        imageProcessing: processed.processing,
        imageProcessings: [processed.processing],
        imageMetadata: processed.imageMetadata,
        imageOriginalMetadata: processed.imageOriginalMetadata,
        updatedAt: new Date(),
      },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ error: 'السؤال غير موجود' });
    }

    res.json({ success: true, ...processed, question: updated });
    } catch (error) {
    console.error('Upload question image error:', error);
    res.status(mediaErrorStatus(error)).json({
      error: error instanceof Error ? error.message : 'فشل في رفع الصورة',
    });
  }
});

router.post('/questions/upload-image-standalone', requireAdminAuth, uploadQuestionImage.single('image'), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'لم يتم رفع أي صورة' });
    }
    res.json({ success: true, ...(await storeQuestionImage(req.file.buffer, req.file.originalname)) });
  } catch (error) {
    res.status(mediaErrorStatus(error)).json({
      error: error instanceof Error ? error.message : 'فشل في رفع الصورة',
    });
  }
});

router.post('/questions/analyze-images', requireAdminAuth, uploadQuestionImage.array('images', 12), async (req: Request, res: Response) => {
  try {
    const files = (req.files as Express.Multer.File[] | undefined) || [];
    if (files.length === 0) {
      return res.status(400).json({ error: 'أرفق صورة واحدة على الأقل' });
    }

    const processedImages = await Promise.all(files.map(async file => ({
      ...(await storeQuestionImage(file.buffer, file.originalname)),
      filename: file.originalname,
    })));

    let extractionResult: Awaited<ReturnType<typeof extractQuestionFromImages>> = {
      extraction: null,
      status: 'unavailable',
      message: 'تعذر تشغيل تحليل الصور.',
    };
    try {
      extractionResult = await extractQuestionFromImages(files.map(file => file.buffer));
    } catch (error) {
      console.error('Question image extraction error:', error);
    }

    res.json({
      success: true,
      images: processedImages,
      extraction: extractionResult.extraction,
      extractionStatus: extractionResult.status,
      extractionError: extractionResult.message,
      extractionAvailable: extractionResult.status === 'ready' && Boolean(extractionResult.extraction),
    });
  } catch (error) {
    console.error('Analyze question images error:', error);
    res.status(mediaErrorStatus(error)).json({
      error: error instanceof Error ? error.message : 'تعذرت معالجة صور السؤال',
    });
  }
});

router.get('/question-images/original/:filename', requireAdminAuth, (req: Request, res: Response) => {
  const originalPath = getPrivateQuestionImageOriginal(req.params.filename);
  if (!originalPath || !fs.existsSync(originalPath)) {
    return res.status(404).json({ error: 'الصورة الأصلية غير موجودة' });
  }
  return res.sendFile(path.resolve(originalPath));
});

router.post('/questions/seed-from-json', requireAdminAuth, async (req: Request, res: Response) => {
  res.status(410).json({ error: 'تم إيقاف استيراد بنك الأسئلة القديم. استخدم استيراد المحتوى المراجع الجديد.' });
});

// ── CHAT / SUPPORT ────────────────────────────────────────────

router.post('/chat/send', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const adminSession = (req.session as any).admin;
    const { toUserId, content } = req.body;

    if (!toUserId || !content?.trim()) {
      return res.status(400).json({ error: 'المستخدم والمحتوى مطلوبان' });
    }

    const message = await ChatMessage.create({
      fromUserId: adminSession.adminId,
      fromUserName: adminSession.fullName || 'الدعم الفني',
      fromUserRole: 'admin',
      toUserId,
      content: content.trim(),
      isRead: false,
    });

    const { wss } = await import('./websocket');
    wss.broadcastToUser(toUserId, { type: 'new_message', message });

    res.status(201).json({ success: true, message });
  } catch (error) {
    console.error('Send message error:', error);
    res.status(500).json({ error: 'فشل في إرسال الرسالة' });
  }
});

// ── ADMIN CHAT ────────────────────────────────────────────────

router.get('/chat/conversations', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const rawConversations = await ChatMessage.aggregate([
      { $match: { $or: [{ toUserId: 'admin' }, { fromUserId: 'admin' }] } },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: {
            $cond: [{ $eq: ['$fromUserId', 'admin'] }, '$toUserId', '$fromUserId']
          },
          lastMessage: { $first: '$content' },
          lastTime: { $first: '$createdAt' },
          userName: { $first: '$fromUserName' },
          unreadCount: {
            $sum: { $cond: [{ $and: [{ $eq: ['$toUserId', 'admin'] }, { $eq: ['$isRead', false] }] }, 1, 0] }
          }
        }
      },
      { $sort: { lastTime: -1 } }
    ]);

    const conversations = rawConversations.map(c => ({
      userId: c._id,
      userName: c.userName || 'طالب',
      lastMessage: c.lastMessage,
      lastTime: new Date(c.lastTime).toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }),
      unreadCount: c.unreadCount,
    }));

    res.json({ conversations });
  } catch (error) {
    console.error('Conversations error:', error);
    res.status(500).json({ error: 'فشل في جلب المحادثات' });
  }
});

router.get('/chat/messages/:userId', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;

    const messages = await ChatMessage.find({
      $or: [
        { fromUserId: userId, toUserId: 'admin' },
        { fromUserId: 'admin', toUserId: userId },
      ]
    }).sort({ createdAt: 1 }).limit(200);

    await ChatMessage.updateMany(
      { fromUserId: userId, toUserId: 'admin', isRead: false },
      { isRead: true }
    );

    res.json({ messages });
  } catch (error) {
    res.status(500).json({ error: 'فشل في جلب الرسائل' });
  }
});

// ── INSTITUTION REQUESTS ──────────────────────────────────────

router.get('/institutions/active', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const [institutions, approvedRequests] = await Promise.all([
      Institution.find({ isActive: { $ne: false } }).sort({ name: 1 }).lean(),
      InstitutionRequest.find({ status: 'approved' }).sort({ institutionName: 1 }).lean(),
    ]);
    const institutionIds = institutions.map((institution: any) => institution._id);
    const members = institutionIds.length
      ? await User.find({
          institutionId: { $in: institutionIds },
          role: { $in: ['teacher', 'student'] },
          isActive: { $ne: false },
        })
          .select('_id institutionId role fullName username email phone isActive lastVisit createdAt')
          .sort({ role: 1, fullName: 1, username: 1 })
          .lean()
      : [];

    const membersByInstitution = new Map<string, { teachers: any[]; students: any[] }>();
    for (const member of members as any[]) {
      const key = String(member.institutionId);
      const group = membersByInstitution.get(key) || { teachers: [], students: [] };
      const safeMember = {
        id: String(member._id),
        fullName: member.fullName || member.username || 'بدون اسم',
        username: member.username || '',
        email: member.email || '',
        phone: member.phone || '',
        lastVisit: member.lastVisit || null,
        createdAt: member.createdAt || null,
      };
      if (member.role === 'teacher') group.teachers.push(safeMember);
      if (member.role === 'student') group.students.push(safeMember);
      membersByInstitution.set(key, group);
    }

    const result = institutions.map((institution: any) => {
      const group = membersByInstitution.get(String(institution._id)) || { teachers: [], students: [] };
      return {
        id: String(institution._id),
        name: institution.name,
        nameEn: institution.nameEn || '',
        type: institution.type,
        city: institution.city || '',
        email: institution.email || '',
        phone: institution.phone || '',
        subscriptionType: institution.subscriptionType || 'free',
        subscriptionEndDate: institution.subscriptionEndDate || null,
        maxTeachers: institution.maxTeachers || 0,
        maxStudents: institution.maxStudents || 0,
        teacherCount: group.teachers.length,
        studentCount: group.students.length,
        teachers: group.teachers,
        students: group.students,
      };
    });

    const canonicalEmails = new Set(
      result.map((institution) => String(institution.email || '').trim().toLowerCase()).filter(Boolean),
    );
    for (const request of approvedRequests as any[]) {
      const email = String(request.email || '').trim().toLowerCase();
      if (email && canonicalEmails.has(email)) continue;
      result.push({
        id: `request-${String(request._id)}`,
        name: request.institutionName,
        nameEn: '',
        type: request.institutionType === 'training_center' ? 'institute' : request.institutionType,
        city: request.city || '',
        email,
        phone: request.phone || request.whatsapp || '',
        subscriptionType: 'basic',
        subscriptionEndDate: null,
        maxTeachers: 10,
        maxStudents: Number(request.studentsCount) || 100,
        teacherCount: 0,
        studentCount: 0,
        teachers: [],
        students: [],
      });
    }

    res.json({
      institutions: result,
      totals: {
        institutions: result.length,
        teachers: result.reduce((sum, institution) => sum + institution.teacherCount, 0),
        students: result.reduce((sum, institution) => sum + institution.studentCount, 0),
      },
    });
  } catch (error) {
    req.log?.error({ error }, 'Failed to load active institutions');
    res.status(500).json({ error: 'فشل في جلب المؤسسات النشطة' });
  }
});

router.get('/institution-requests', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const status = req.query.status as string;
    const requests = await mongoStorage.getInstitutionRequests(status);
    res.json({ requests, total: requests.length });
  } catch (error) {
    res.status(500).json({ error: 'فشل في جلب طلبات المؤسسات' });
  }
});

router.post('/institution-requests/:id/approve', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const adminSession = (req.session as any).admin;
    const result = await mongoStorage.approveInstitutionRequest(req.params.id, adminSession.adminId);
    if (!result) return res.status(404).json({ error: 'الطلب غير موجود' });
    const request = result.toObject ? result.toObject() : result;
    const institutionType = request.institutionType === 'training_center'
      ? 'institute'
      : request.institutionType;
    await Institution.findOneAndUpdate(
      { email: String(request.email || '').trim().toLowerCase() },
      {
        $setOnInsert: {
          name: request.institutionName,
          type: institutionType,
          email: String(request.email || '').trim().toLowerCase(),
          phone: request.phone || request.whatsapp || '',
          city: request.city || '',
          maxStudents: Number(request.studentsCount) || 100,
          maxTeachers: 10,
          subscriptionType: 'basic',
          isActive: true,
        },
      },
      { upsert: true, returnDocument: 'after', runValidators: true },
    );
    res.json({ success: true, request: result });
  } catch (error) {
    res.status(500).json({ error: 'فشل في الموافقة على الطلب' });
  }
});

router.post('/institution-requests/:id/reject', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const adminSession = (req.session as any).admin;
    const { reason } = req.body;
    const result = await mongoStorage.rejectInstitutionRequest(req.params.id, adminSession.adminId, reason);
    if (!result) return res.status(404).json({ error: 'الطلب غير موجود' });
    res.json({ success: true, request: result });
  } catch (error) {
    res.status(500).json({ error: 'فشل في رفض الطلب' });
  }
});

// ── ADMINS MANAGEMENT ─────────────────────────────────────────

router.get('/admins', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const admins = await Admin.find().select('-password').sort({ createdAt: -1 });
    res.json({ admins });
  } catch (error) {
    res.status(500).json({ error: 'فشل في جلب المديرين' });
  }
});

router.post('/admins', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { username, password, email, fullName, role } = req.body;
    const hashedPassword = await bcrypt.hash(password, 10);
    const admin = await Admin.create({
      username, password: hashedPassword, email, fullName,
      role: role || 'admin',
      permissions: role === 'super_admin' ? ['all'] : ['view_students', 'view_subscriptions'],
    });
    const { password: _, ...adminData } = admin.toObject();
    res.status(201).json({ success: true, admin: adminData });
  } catch (error: any) {
    if (error.code === 11000) {
      return res.status(400).json({ error: 'اسم المستخدم أو البريد مستخدم بالفعل' });
    }
    res.status(500).json({ error: 'فشل في إنشاء المدير' });
  }
});

// =========== Broadcast Email ============
router.get('/email/config', requireAdminAuth, (_req: Request, res: Response) => {
  res.json(getMailboxConfig());
});

router.get('/email/messages', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    res.json(req.query.folder === 'sent' ? await listSentMessages() : await listInboxMessages());
  } catch (error) {
    console.error('[Mailbox] list failed:', error);
    res.status(502).json({ error: 'تعذر الاتصال بصندوق البريد' });
  }
});

router.get('/email/messages/:uid', requireAdminAuth, async (req: Request, res: Response) => {
  const uid = Number(req.params.uid);
  if (!Number.isInteger(uid) || uid <= 0) return res.status(400).json({ error: 'معرّف الرسالة غير صحيح' });
  try {
    res.json(req.query.folder === 'sent' ? await getMailboxMessage(getMailboxConfig().sentFolder, uid) : await getInboxMessage(uid));
  } catch (error) {
    console.error('[Mailbox] message read failed:', error);
    res.status(404).json({ error: 'الرسالة غير موجودة أو تعذر قراءتها' });
  }
});

router.patch('/email/messages/:uid/read', requireAdminAuth, async (req: Request, res: Response) => {
  const uid = Number(req.params.uid);
  if (!Number.isInteger(uid) || uid <= 0) return res.status(400).json({ error: 'معرّف الرسالة غير صحيح' });
  try {
    const folder = req.query.folder === 'sent' ? getMailboxConfig().sentFolder : 'INBOX';
    res.json(await markMailboxMessage(folder, uid, Boolean(req.body?.seen)));
  } catch {
    res.status(404).json({ error: 'تعذر تحديث حالة الرسالة' });
  }
});

router.delete('/email/messages/:uid', requireAdminAuth, async (req: Request, res: Response) => {
  const uid = Number(req.params.uid);
  if (!Number.isInteger(uid) || uid <= 0) return res.status(400).json({ error: 'معرّف الرسالة غير صحيح' });
  try {
    const folder = req.query.folder === 'sent' ? getMailboxConfig().sentFolder : 'INBOX';
    res.json(await deleteMailboxMessage(folder, uid));
  } catch {
    res.status(404).json({ error: 'تعذر حذف الرسالة' });
  }
});

router.post('/email/messages', requireAdminAuth, async (req: Request, res: Response) => {
  const { to, subject, text, html, inReplyTo, references } = req.body || {};
  if (!to || !subject || !text) return res.status(400).json({ error: 'المستلم والعنوان والمحتوى مطلوبة' });
  try {
    const sent = await sendMailboxEmail(
      String(to).trim(),
      String(subject).trim(),
      String(text),
      html ? String(html) : undefined,
      { inReplyTo: inReplyTo ? String(inReplyTo) : undefined, references: references ? String(references) : undefined },
    );
    if (!sent) return res.status(502).json({ error: 'تعذر إرسال البريد' });
    res.json({ success: true });
  } catch (error) {
    console.error('[Mailbox] send failed:', error);
    res.status(502).json({ error: 'تعذر إرسال البريد' });
  }
});

router.post('/broadcast-email', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { subject, body, targetGroup } = req.body;
    if (!subject || !body) return res.status(400).json({ error: 'الموضوع والمحتوى مطلوبان' });

    const { User } = await import('./mongodb/models');
    let query: any = {};
    if (targetGroup === 'subscribed') query.subscriptionStatus = 'active';
    else if (targetGroup === 'free') query = { $or: [{ subscriptionStatus: { $exists: false } }, { subscriptionStatus: 'free' }] };

    const users = await User.find(query, { email: 1, fullName: 1, username: 1 }).limit(5000);
    const emailsToSend = users.filter((u: any) => u.email);

    let sent = 0;
    let failed = 0;
    const { sendCustomEmail } = await import('./services/emailService');

    for (const user of emailsToSend) {
      try {
        const htmlBody = `
          <div style="font-family: Arial, sans-serif; direction: rtl; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; border-radius: 12px; margin-bottom: 20px; text-align: center;">
              <h1 style="color: white; margin: 0; font-size: 24px;">منصة قدراتك</h1>
            </div>
            <div style="background: #f9f9f9; padding: 25px; border-radius: 12px; line-height: 1.8; color: #333;">
              <p>مرحباً ${(user as any).fullName || (user as any).username || 'الطالب'},</p>
              <div style="margin: 20px 0;">${body.replace(/\n/g, '<br/>')}</div>
              <p style="color: #888; font-size: 13px; margin-top: 30px; border-top: 1px solid #eee; padding-top: 15px;">
                منصة قدراتك - رحلتك نحو التميز والإبداع
              </p>
            </div>
          </div>`;
        const success = await sendCustomEmail((user as any).email, subject, htmlBody, body);
        if (success) sent++; else failed++;
      } catch { failed++; }
    }

    res.json({ success: true, sent, failed, total: emailsToSend.length });
  } catch (error) {
    console.error('Broadcast email error:', error);
    res.status(500).json({ error: 'فشل في إرسال البريد' });
  }
});

// =========== Create Manual Subscription ============
router.post('/subscriptions/create-manual', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { userId, type, durationDays, price, notes } = req.body;
    const subscriptionTypes = new Set(['free', 'Pro', 'Pro Life', 'Pro Life Plus']);
    const { User, Subscription, PlatformSetting } = await import('./mongodb/models');
    const planSetting = await PlatformSetting.findOne({ key: 'subscription_primary_plan' }).lean();
    const primaryPlan = (planSetting?.value || {}) as Record<string, unknown>;
    const parsedDurationDays = type === 'Pro'
      ? Number(primaryPlan.durationDays || 90)
      : Number(durationDays);
    const parsedPrice = type === 'Pro'
      ? Number(primaryPlan.priceSar ?? 39)
      : Number(price ?? 0);
    if (
      typeof userId !== 'string' ||
      typeof type !== 'string' ||
      !subscriptionTypes.has(type) ||
      !Number.isInteger(parsedDurationDays) ||
      parsedDurationDays < 1 ||
      parsedDurationDays > 3650 ||
      !Number.isFinite(parsedPrice) ||
      parsedPrice < 0
    ) {
      return res.status(400).json({ error: 'userId ونوع الاشتراك والمدة مطلوبة' });
    }
    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ error: 'المستخدم غير موجود' });

    const startDate = new Date();
    const endDate = new Date();
    endDate.setDate(endDate.getDate() + parsedDurationDays);

    const adminSession = (req.session as any).admin;
    const sub = await Subscription.create({
      userId,
      type: type as 'free' | 'Pro' | 'Pro Life' | 'Pro Life Plus',
      status: 'active',
      startDate,
      endDate,
      price: parsedPrice,
      paymentMethod: 'manual',
      currency: 'SAR',
      billingSnapshot: {
        name: String(user.fullName || user.username || 'الطالب'),
        email: String(user.email || ''),
        phone: String(user.whatsappPhone || user.phone || ''),
      },
      notes: notes || `أضيف يدوياً بواسطة ${adminSession?.username}`,
      approvedBy: adminSession?._id,
      approvedAt: new Date(),
    });

    await User.findByIdAndUpdate(userId, {
      subscriptionType: type,
      subscriptionStatus: 'active',
      subscriptionStartDate: startDate,
      subscriptionEndDate: endDate,
      isSubscribed: true,
    });
    void notifyAdminSubscription({
      studentName: user.fullName || user.username,
      plan: type,
      price: parsedPrice,
      paymentMethod: 'manual',
      status: 'active',
    }).catch((error) =>
      console.error('Admin manual-subscription WhatsApp notification failed:', error),
    );
    void notifyStudentSubscriptionActivated({
      userId: String(user._id),
      plan: type,
      price: parsedPrice,
      endDate,
      invoiceNumber: subscriptionInvoiceNumber(sub),
      invoiceUrl: createSubscriptionInvoiceUrl(sub) || undefined,
    }).catch((error) =>
      console.error('Student manual-subscription WhatsApp notification failed:', error),
    );

    res.status(201).json({ success: true, subscription: sub });
  } catch (error) {
    console.error('Create manual subscription error:', error);
    res.status(500).json({ error: 'فشل في إنشاء الاشتراك' });
  }
});

// =========== EMPLOYEE MANAGEMENT ============
router.get('/employees', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { Employee } = await import('./mongodb/models');
    const employees = await Employee.find().sort({ createdAt: -1 }).lean();
    res.json({ employees, total: employees.length });
  } catch (error) {
    res.status(500).json({ error: 'فشل في جلب الموظفين' });
  }
});

router.post('/employees', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { Employee } = await import('./mongodb/models');
    const { fullName, email, phone, role, department, salary, joinDate, permissions, notes } = req.body;
    if (!fullName || !email) return res.status(400).json({ error: 'الاسم والبريد مطلوبان' });
    const employee = await Employee.create({ fullName, email, phone, role: role || 'موظف', department: department || 'عام', salary: salary || 0, joinDate: joinDate ? new Date(joinDate) : new Date(), permissions: permissions || [], notes, status: 'active' });
    res.status(201).json({ success: true, employee });
  } catch (error: any) {
    if (error.code === 11000) return res.status(400).json({ error: 'البريد الإلكتروني مستخدم بالفعل' });
    res.status(500).json({ error: 'فشل في إضافة الموظف' });
  }
});

router.put('/employees/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { Employee } = await import('./mongodb/models');
    const employee = await Employee.findByIdAndUpdate(req.params.id, { ...req.body, updatedAt: new Date() }, { new: true });
    if (!employee) return res.status(404).json({ error: 'الموظف غير موجود' });
    res.json({ success: true, employee });
  } catch (error) {
    res.status(500).json({ error: 'فشل في تحديث الموظف' });
  }
});

router.delete('/employees/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { Employee } = await import('./mongodb/models');
    await Employee.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'فشل في حذف الموظف' });
  }
});

// =========== ACCOUNTING / FINANCE ============
router.get('/accounting/summary', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { Subscription, Expense, Employee } = await import('./mongodb/models');
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfYear = new Date(now.getFullYear(), 0, 1);

    const [monthRevenue, yearRevenue, totalRevenue] = await Promise.all([
      Subscription.aggregate([{ $match: { status: 'active', createdAt: { $gte: startOfMonth } } }, { $group: { _id: null, total: { $sum: '$price' } } }]),
      Subscription.aggregate([{ $match: { status: { $in: ['active', 'expired'] }, createdAt: { $gte: startOfYear } } }, { $group: { _id: null, total: { $sum: '$price' } } }]),
      Subscription.aggregate([{ $match: { status: { $in: ['active', 'expired'] } } }, { $group: { _id: null, total: { $sum: '$price' } } }]),
    ]);

    const [monthExpenses, yearExpenses, expenses] = await Promise.all([
      Expense.aggregate([{ $match: { date: { $gte: startOfMonth } } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
      Expense.aggregate([{ $match: { date: { $gte: startOfYear } } }, { $group: { _id: null, total: { $sum: '$amount' } } }]),
      Expense.find().sort({ date: -1 }).limit(50).lean(),
    ]);

    const employees = await Employee.find({ status: 'active' }).lean();
    const monthlySalaries = employees.reduce((sum: number, e: any) => sum + (e.salary || 0), 0);

    const revenueByType = await Subscription.aggregate([
      { $match: { status: { $in: ['active', 'expired'] }, createdAt: { $gte: startOfMonth } } },
      { $group: { _id: '$type', total: { $sum: '$price' }, count: { $sum: 1 } } }
    ]);

    res.json({
      revenue: {
        thisMonth: monthRevenue[0]?.total || 0,
        thisYear: yearRevenue[0]?.total || 0,
        total: totalRevenue[0]?.total || 0,
        byType: revenueByType,
      },
      expenses: {
        thisMonth: (monthExpenses[0]?.total || 0) + monthlySalaries,
        thisYear: yearExpenses[0]?.total || 0,
        list: expenses,
        monthlySalaries,
      },
      profit: {
        thisMonth: (monthRevenue[0]?.total || 0) - (monthExpenses[0]?.total || 0) - monthlySalaries,
        thisYear: (yearRevenue[0]?.total || 0) - (yearExpenses[0]?.total || 0),
      },
      employees: { count: employees.length, monthlySalaries },
    });
  } catch (error) {
    console.error('Accounting error:', error);
    res.status(500).json({ error: 'فشل في جلب بيانات المحاسبة' });
  }
});

router.post('/accounting/expenses', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { Expense } = await import('./mongodb/models');
    const { title, amount, category, date, description } = req.body;
    if (!title || !amount) return res.status(400).json({ error: 'العنوان والمبلغ مطلوبان' });
    const adminSession = (req.session as any).admin;
    const expense = await Expense.create({ title, amount, category: category || 'عام', date: date ? new Date(date) : new Date(), description, createdBy: adminSession?.username || 'admin' });
    res.status(201).json({ success: true, expense });
  } catch (error) {
    res.status(500).json({ error: 'فشل في إضافة المصروف' });
  }
});

router.delete('/accounting/expenses/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { Expense } = await import('./mongodb/models');
    await Expense.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'فشل في حذف المصروف' });
  }
});

// =========== Delete All Questions by Category ============
router.delete('/questions/category/:category/all', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { category } = req.params;
    if (!['verbal', 'quantitative'].includes(category)) {
      return res.status(400).json({ error: 'الفئة غير صحيحة' });
    }
    const result = await Question.deleteMany({ category: category as 'verbal' | 'quantitative' });
    res.json({ success: true, deletedCount: result.deletedCount, message: `تم حذف ${result.deletedCount} سؤال من فئة ${category === 'quantitative' ? 'الكمي' : 'اللفظي'}` });
  } catch (error) {
    console.error('Delete questions by category error:', error);
    res.status(500).json({ error: 'فشل في حذف الأسئلة' });
  }
});

// =========== Scheduled Exams Admin ============
router.get('/scheduled-exams', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { ExamBooking } = await import('./mongodb/models');
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const status = req.query.status as string;

    const query: any = {};
    if (status && status !== 'all') query.status = status;

    const total = await ExamBooking.countDocuments(query);
    const exams = await ExamBooking.find(query)
      .populate('userId', 'username fullName email')
      .sort({ scheduledAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    res.json({ exams, total, page, totalPages: Math.ceil(total / limit) });
  } catch (error) {
    res.status(500).json({ error: 'فشل في جلب الاختبارات' });
  }
});

// =========== TEST TEMPLATES ============
router.get('/test-templates', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { TestTemplate } = await import('./mongodb/models');
    const templates = await TestTemplate.find().sort({ order: 1, createdAt: -1 }).lean();
    res.json({ templates });
  } catch (error) {
    res.status(500).json({ error: 'فشل في جلب قوالب الاختبارات' });
  }
});

router.post('/test-templates', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { TestTemplate } = await import('./mongodb/models');
    const adminSession = (req.session as any).admin;
    const { name, type, difficulty, questionCount, timeLimit, subcategories, isActive, isPro, description, instructions, order } = req.body;
    if (!name || !type) return res.status(400).json({ error: 'اسم الاختبار ونوعه مطلوبان' });
    const template = await TestTemplate.create({
      name, type, difficulty: difficulty || 'mixed',
      questionCount: questionCount || 20,
      timeLimit: timeLimit || 30,
      subcategories: subcategories || [],
      isActive: isActive !== false,
      isPro: isPro || false,
      description, instructions,
      order: order || 0,
      createdBy: adminSession?.username || 'admin',
    });
    res.status(201).json({ success: true, template });
  } catch (error) {
    res.status(500).json({ error: 'فشل في إنشاء قالب الاختبار' });
  }
});

router.put('/test-templates/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { TestTemplate } = await import('./mongodb/models');
    const update = { ...req.body, updatedAt: new Date() };
    const template = await TestTemplate.findByIdAndUpdate(req.params.id, update, { new: true });
    if (!template) return res.status(404).json({ error: 'القالب غير موجود' });
    res.json({ success: true, template });
  } catch (error) {
    res.status(500).json({ error: 'فشل في تحديث القالب' });
  }
});

router.delete('/test-templates/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { TestTemplate } = await import('./mongodb/models');
    await TestTemplate.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'فشل في حذف القالب' });
  }
});

// =========== ANNOUNCEMENTS ============
router.get('/announcements', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { Announcement } = await import('./mongodb/models');
    const announcements = await Announcement.find().sort({ createdAt: -1 }).lean();
    res.json({ announcements });
  } catch (error) {
    res.status(500).json({ error: 'فشل في جلب الإعلانات' });
  }
});

router.post('/announcements', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { Announcement } = await import('./mongodb/models');
    const adminSession = (req.session as any).admin;
    const { title, message, type, target, isActive, expiresAt, link, linkText } = req.body;
    if (!title || !message) return res.status(400).json({ error: 'العنوان والرسالة مطلوبان' });
    const announcement = await Announcement.create({
      title, message, type: type || 'info', target: target || 'all',
      isActive: isActive !== false,
      expiresAt: expiresAt ? new Date(expiresAt) : undefined,
      link, linkText,
      createdBy: adminSession?.username || 'admin',
    });
    res.status(201).json({ success: true, announcement });
  } catch (error) {
    res.status(500).json({ error: 'فشل في إنشاء الإعلان' });
  }
});

router.put('/announcements/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { Announcement } = await import('./mongodb/models');
    const announcement = await Announcement.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!announcement) return res.status(404).json({ error: 'الإعلان غير موجود' });
    res.json({ success: true, announcement });
  } catch (error) {
    res.status(500).json({ error: 'فشل في تحديث الإعلان' });
  }
});

router.delete('/announcements/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { Announcement } = await import('./mongodb/models');
    await Announcement.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'فشل في حذف الإعلان' });
  }
});

// =========== PLATFORM SETTINGS ============
const DEFAULT_SETTINGS = [
  { key: 'platform_name', label: 'اسم المنصة', value: 'منصة قدراتك التعليمية', type: 'text', category: 'general', description: 'اسم المنصة الظاهر للمستخدمين' },
  { key: 'platform_tagline', label: 'شعار المنصة', value: 'استعد لقياس بشكل احترافي', type: 'text', category: 'general', description: 'الشعار الفرعي للمنصة' },
  { key: 'monthly_price', label: 'سعر الاشتراك الشهري (ر.س)', value: 49, type: 'number', category: 'pricing', description: 'سعر الاشتراك الشهري' },
  { key: 'quarterly_price', label: 'سعر الاشتراك الربع سنوي (ر.س)', value: 39, type: 'number', category: 'pricing', description: 'سعر الاشتراك كل 3 أشهر' },
  { key: 'semi_annual_price', label: 'سعر الاشتراك نصف سنوي (ر.س)', value: 69, type: 'number', category: 'pricing', description: 'سعر الاشتراك كل 6 أشهر' },
  { key: 'annual_price', label: 'سعر الاشتراك السنوي (ر.س)', value: 299, type: 'number', category: 'pricing', description: 'سعر الاشتراك السنوي' },
  { key: 'free_questions_limit', label: 'حد أسئلة المجانيين', value: 10, type: 'number', category: 'limits', description: 'عدد الأسئلة المسموح بها للمستخدم المجاني في الاختبار' },
  { key: 'allow_new_registrations', label: 'السماح بالتسجيل الجديد', value: true, type: 'boolean', category: 'access', description: 'هل يمكن للمستخدمين الجدد إنشاء حسابات' },
  { key: 'maintenance_mode', label: 'وضع الصيانة', value: false, type: 'boolean', category: 'access', description: 'تفعيل وضع الصيانة يمنع دخول الطلاب' },
  { key: 'bank_account_name', label: 'اسم صاحب الحساب البنكي', value: 'مؤسسة قدراتك العالية', type: 'text', category: 'payment', description: 'اسم الحساب البنكي لتحويل الاشتراكات' },
  { key: 'unified_number', label: 'الرقم الموحد', value: '', type: 'text', category: 'legal', description: 'الرقم الموحد الظاهر في الفاتورة' },
  { key: 'bank_iban', label: 'رقم الآيبان', value: 'SA0000000000000000000000', type: 'text', category: 'payment', description: 'رقم الآيبان للتحويل البنكي' },
  { key: 'bank_name', label: 'اسم البنك', value: 'بنك الراجحي', type: 'text', category: 'payment', description: 'اسم البنك' },
  { key: 'support_email', label: 'بريد الدعم الفني', value: 'info@qodratak.sa', type: 'text', category: 'contact', description: 'البريد الإلكتروني للدعم الفني والنظام' },
  { key: 'support_whatsapp', label: 'واتساب الدعم', value: '+966510510140', type: 'text', category: 'contact', description: 'رقم واتساب للدعم' },
];

router.get('/settings', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { PlatformSetting } = await import('./mongodb/models');
    let settings: Array<Record<string, any>> = await PlatformSetting.find().lean();
    if (settings.length === 0) {
      const adminSession = (req.session as any).admin;
      const docs = DEFAULT_SETTINGS.map(s => ({ ...s, updatedBy: adminSession?.username || 'admin' }));
      await PlatformSetting.insertMany(docs);
      settings = await PlatformSetting.find().lean();
    }
    const legacySupportEmail = settings.find(setting =>
      setting.key === 'support_email' &&
      ['support@qodratak.com', 'qoudratak@gmail.com', 'Qodratak.Platform@gmail.com'].includes(String(setting.value)),
    );
    if (legacySupportEmail) {
      await PlatformSetting.updateOne(
        { _id: legacySupportEmail._id },
        { $set: { value: 'info@qodratak.sa', updatedAt: new Date() } },
      );
      settings = settings.map(setting =>
        setting._id.equals(legacySupportEmail._id)
          ? { ...setting, value: 'info@qodratak.sa' }
          : setting,
      );
    }
    const legacySemiAnnualPrice = settings.find(setting =>
      setting.key === 'semi_annual_price' && Number(setting.value) === 74,
    );
    if (legacySemiAnnualPrice) {
      await PlatformSetting.updateOne(
        { _id: legacySemiAnnualPrice._id },
        { $set: { value: 69, updatedAt: new Date() } },
      );
      settings = settings.map(setting =>
        setting._id.equals(legacySemiAnnualPrice._id)
          ? { ...setting, value: 69 }
          : setting,
      );
    }
    res.json({ settings });
  } catch (error) {
    res.status(500).json({ error: 'فشل في جلب الإعدادات' });
  }
});

router.put('/settings/:key', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { PlatformSetting } = await import('./mongodb/models');
    const adminSession = (req.session as any).admin;
    const { value } = req.body;
    const setting = await PlatformSetting.findOneAndUpdate(
      { key: req.params.key },
      { value, updatedBy: adminSession?.username || 'admin', updatedAt: new Date() },
      { new: true, upsert: true }
    );
    res.json({ success: true, setting });
  } catch (error) {
    res.status(500).json({ error: 'فشل في تحديث الإعداد' });
  }
});

const DEFAULT_PRIMARY_SUBSCRIPTION_PLAN = {
  key: 'pro',
  type: 'Pro',
  name: 'باقة 3 أشهر',
  durationDays: 90,
  priceSar: 39,
  description: 'اشتراك كامل لمدة 3 أشهر في منصة قدراتك التعليمية.',
  features: [
    'وصول كامل للمحتوى والاختبارات',
    'حفظ التقدم والإحصائيات',
    'خطة يومية ومتابعة مستمرة',
    'دعم فني عبر واتساب',
  ],
};

router.get('/subscription-plan', requireAdminAuth, async (_req: Request, res: Response) => {
  try {
    const { PlatformSetting } = await import('./mongodb/models');
    const setting = await PlatformSetting.findOne({ key: 'subscription_primary_plan' }).lean();
    res.json({ plan: setting?.value || DEFAULT_PRIMARY_SUBSCRIPTION_PLAN });
  } catch (error) {
    console.error('Get subscription plan error:', error);
    res.status(500).json({ error: 'فشل في جلب خطة الاشتراك' });
  }
});

router.put('/subscription-plan', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { PlatformSetting } = await import('./mongodb/models');
    const { name, durationDays, priceSar, description, features } = req.body || {};
    const parsedDuration = Number(durationDays);
    const parsedPrice = Number(priceSar);
    if (
      typeof name !== 'string' || name.trim().length < 2 || name.length > 120 ||
      !Number.isInteger(parsedDuration) || parsedDuration < 1 || parsedDuration > 3650 ||
      !Number.isFinite(parsedPrice) || parsedPrice < 0 || parsedPrice > 100000 ||
      (description !== undefined && (typeof description !== 'string' || description.length > 500)) ||
      (features !== undefined && (!Array.isArray(features) || features.some((item: unknown) => typeof item !== 'string' || item.length > 160)))
    ) {
      return res.status(400).json({ error: 'بيانات الخطة غير صالحة' });
    }

    const adminSession = (req.session as any).admin;
    const plan = {
      ...DEFAULT_PRIMARY_SUBSCRIPTION_PLAN,
      name: name.trim(),
      durationDays: parsedDuration,
      priceSar: parsedPrice,
      description: typeof description === 'string' ? description.trim() : DEFAULT_PRIMARY_SUBSCRIPTION_PLAN.description,
      features: Array.isArray(features) && features.length > 0 ? features.map((item: string) => item.trim()).filter(Boolean) : DEFAULT_PRIMARY_SUBSCRIPTION_PLAN.features,
      updatedAt: new Date().toISOString(),
    };
    const setting = await PlatformSetting.findOneAndUpdate(
      { key: 'subscription_primary_plan' },
      {
        value: plan,
        label: 'الخطة الأساسية للاشتراك',
        type: 'json',
        category: 'pricing',
        description: 'السعر والمدة المعروضان للطلاب ويستخدمهما الخادم في طلبات الاشتراك',
        updatedBy: adminSession?.username || 'admin',
        updatedAt: new Date(),
      },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    );
    res.json({ success: true, plan: setting.value });
  } catch (error) {
    console.error('Update subscription plan error:', error);
    res.status(500).json({ error: 'فشل في تحديث خطة الاشتراك' });
  }
});

// =========== WHATSAPP CONNECTION ============
router.get('/whatsapp/status', requireAdminAuth, async (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, private');
  res.json(await getWhatsAppStatus());
});

router.post('/whatsapp/connect', requireAdminAuth, async (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, private');
  try {
    res.json(await connectWhatsApp());
  } catch (error) {
    const result = whatsAppErrorResponse(error);
    _req.log.warn({ code: result.code }, 'WhatsApp connect failed');
    res.status(result.code === 'session_busy' ? 409 : 503).json(result);
  }
});

router.post('/whatsapp/disconnect', requireAdminAuth, async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store, private');
  try {
    const clearSession = req.body?.clearSession === true;
    if (clearSession && req.body?.confirmUnlink !== true) {
      res.status(400).json({ error: 'يجب تأكيد فك الربط وحذف الجلسة أولًا.', code: 'unlink_confirmation_required' });
      return;
    }
    res.json(await disconnectWhatsApp(clearSession));
  } catch (error) {
    const result = whatsAppErrorResponse(error);
    req.log.warn({ code: result.code }, 'WhatsApp disconnect failed');
    res.status(result.code === 'session_busy' ? 409 : 503).json(result);
  }
});

router.post('/whatsapp/test-message', requireAdminAuth, async (req: Request, res: Response) => {
  void req;
  res.status(403).json({ error: 'رسائل الاختبار معطلة لحماية رقم واتساب' });
});

router.post('/whatsapp/test-invoice', requireAdminAuth, async (req: Request, res: Response): Promise<void> => {
  const parsedBody = SendAdminTestInvoiceBody.safeParse(req.body);
  if (!parsedBody.success) {
    res.status(400).json({ error: 'أدخل رقم واتساب صالحًا' });
    return;
  }

  const phone = normalizeAdminTestInvoicePhone(parsedBody.data.phone);
  if (!phone) {
    res.status(400).json({ error: 'أدخل رقم واتساب صالحًا' });
    return;
  }

  const adminId = String((req.session as any)?.admin?.adminId || (req.session as any)?.adminId || '');
  if (!adminId) {
    res.status(401).json({ error: 'يجب تسجيل الدخول كمدير' });
    return;
  }

  const now = Date.now();
  const lastSentAt = adminTestInvoiceSentAt.get(adminId) || 0;
  if (now - lastSentAt < ADMIN_TEST_INVOICE_COOLDOWN_MS) {
    const retryAfterSeconds = Math.ceil((ADMIN_TEST_INVOICE_COOLDOWN_MS - (now - lastSentAt)) / 1000);
    res.setHeader('Retry-After', String(retryAfterSeconds));
    res.status(429).json({
      error: `أُرسلت فاتورة اختبار مؤخرًا؛ حاول بعد ${retryAfterSeconds} ثانية`,
      retryAfterSeconds,
    });
    return;
  }

  adminTestInvoiceSentAt.set(adminId, now);
  const reference = `DEMO-${new Date(now).getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`;
  try {
    await sendWhatsAppText(
      phone,
      buildAdminTestInvoiceMessage(reference, new Date(now)),
      'admin_test_invoice',
    );
    res.json(SendAdminTestInvoiceResponse.parse({
      success: true,
      providerAccepted: true,
      message: 'قبل مزود الرسائل طلب الإرسال؛ لا يوجد تأكيد باستلام الهاتف.',
    }));
  } catch (error) {
    const errorCode = error instanceof Error ? error.message : 'UNKNOWN';
    req.log.warn({ errorCode }, 'Admin test invoice send failed');
    const message = errorCode === 'WHATSAPP_NOT_CONNECTED'
      ? 'اربط واتساب أو تحقق من إعداد مزود الرسائل'
      : 'تعذر إرسال فاتورة الاختبار الآن';
    res.status(503).json({ error: message });
  }
});

router.post('/whatsapp/financial-report', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const period = String(req.body?.period || '');
    if (period !== 'daily') {
      return res.status(400).json({ error: 'المتاح هو تقرير نهاية اليوم فقط' });
    }
    await sendAdminFinancialReport(period as 'daily' | 'weekly' | 'monthly');
    res.json({ success: true, message: 'تم إرسال التقرير المالي إلى رقم الإدارة' });
  } catch (error: any) {
    console.error('[WhatsApp] Financial report failed:', error?.message || error);
    const message =
      error?.message === 'WHATSAPP_NOT_CONNECTED'
        ? 'اربط واتساب أولاً'
        : 'تعذر إرسال التقرير المالي حاليًا';
    res.status(400).json({ error: message });
  }
});

router.post('/whatsapp/notification-test', requireAdminAuth, async (_req: Request, res: Response) => {
  res.status(403).json({ error: 'تنبيهات الاختبار معطلة لحماية رقم واتساب' });
});

router.post('/whatsapp/campaign', requireAdminAuth, async (req: Request, res: Response) => {
  void req;
  res.status(403).json({ error: 'حملات واتساب معطلة لحماية الرقم من الحظر' });
});

router.get('/whatsapp/conversations', requireAdminAuth, async (_req: Request, res: Response) => {
  try {
    if (mongoose.connection.readyState === 1) {
      const rows = await WhatsAppMessage.aggregate([
        { $sort: { createdAt: -1 } },
        {
          $group: {
            _id: '$phone',
            senderName: { $first: '$senderName' },
            lastMessage: { $first: '$content' },
            lastTime: { $first: '$createdAt' },
            direction: { $first: '$direction' },
          },
        },
        { $sort: { lastTime: -1 } },
        { $limit: 200 },
      ]);
      return res.json({
        conversations: rows.map((row) => ({
          phone: row._id,
          senderName: row.senderName || row._id,
          lastMessage: row.lastMessage,
          lastTime: row.lastTime,
          direction: row.direction,
        })),
      });
    }

    const grouped = new Map<string, any>();
    for (const message of getRecentWhatsAppMessages().reverse()) {
      if (!grouped.has(message.phone)) grouped.set(message.phone, message);
    }
    return res.json({
      conversations: Array.from(grouped.values()).map((message) => ({
        phone: message.phone,
        senderName: message.senderName,
        lastMessage: message.content,
        lastTime: message.createdAt,
        direction: message.direction,
      })),
    });
  } catch (error) {
    console.error('[WhatsApp] conversations error:', error);
    return res.status(500).json({ error: 'تعذر تحميل محادثات واتساب' });
  }
});

router.get('/whatsapp/messages/:phone', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const phone = String(req.params.phone || '').replace(/\D/g, '');
    if (!phone) return res.status(400).json({ error: 'رقم المحادثة غير صالح' });
    if (mongoose.connection.readyState === 1) {
      const messages = await WhatsAppMessage.find({ phone }).sort({ createdAt: 1 }).limit(300).lean();
      return res.json({ messages });
    }
    return res.json({ messages: getRecentWhatsAppMessages(phone) });
  } catch (error) {
    console.error('[WhatsApp] messages error:', error);
    return res.status(500).json({ error: 'تعذر تحميل الرسائل' });
  }
});

router.post('/whatsapp/messages/:phone', requireAdminAuth, async (req: Request, res: Response) => {
  void req;
  return res.status(403).json({ error: 'الإرسال اليدوي معطل؛ واتساب مخصص للرموز والمعاملات فقط' });
});

// =========== SUPPORT TICKETS ============
router.post('/support-tickets/:id/notify', requireAdminAuth, async (req: Request, res: Response) => {
  if (!/^[0-9a-f]{24}$/i.test(String(req.params.id))) return res.status(400).json({ error: 'معرف التذكرة غير صالح' });
  try {
    const { SupportTicket } = await import('./mongodb/models');
    const ticket = await SupportTicket.findOneAndUpdate({
      _id: req.params.id, whatsappNotificationStatus: 'failed',
    }, {
      $set: { whatsappNotificationStatus: 'pending', whatsappAttempts: 0 },
      $unset: { whatsappNextAttemptAt: 1, whatsappLockedUntil: 1 },
    }, { new: true });
    if (!ticket) return res.status(409).json({ error: 'التذكرة غير موجودة أو التنبيه أُرسل أو ما زال قيد الإرسال' });
    const { deliverSupportTicketNotification } = await import('./services/supportTicketNotifications');
    void deliverSupportTicketNotification(String(ticket._id)).catch(() => {});
    return res.json({ success: true });
  } catch {
    return res.status(503).json({ error: 'تعذر إعادة إرسال التنبيه الآن' });
  }
});
router.get('/support-tickets', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { SupportTicket } = await import('./mongodb/models');
    const status = req.query.status as string;
    const query: any = {};
    if (status && status !== 'all') query.status = status;
    const tickets = await SupportTicket.find(query).sort({ createdAt: -1 }).lean();
    const counts = {
      open: await SupportTicket.countDocuments({ status: 'open' }),
      in_progress: await SupportTicket.countDocuments({ status: 'in_progress' }),
      resolved: await SupportTicket.countDocuments({ status: 'resolved' }),
    };
    res.json({ tickets, counts });
  } catch (error) {
    res.status(500).json({ error: 'فشل في جلب التذاكر' });
  }
});

router.put('/support-tickets/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { SupportTicket } = await import('./mongodb/models');
    const adminSession = (req.session as any).admin;
    const updates: any = { ...req.body, updatedAt: new Date() };
    if (updates.status === 'resolved' && !updates.resolvedAt) {
      updates.resolvedAt = new Date();
      updates.resolvedBy = adminSession?.username || 'admin';
    }
    const ticket = await SupportTicket.findByIdAndUpdate(req.params.id, updates, { new: true });
    if (!ticket) return res.status(404).json({ error: 'التذكرة غير موجودة' });
    res.json({ success: true, ticket });
  } catch (error) {
    res.status(500).json({ error: 'فشل في تحديث التذكرة' });
  }
});

router.delete('/support-tickets/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { SupportTicket } = await import('./mongodb/models');
    await SupportTicket.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'فشل في حذف التذكرة' });
  }
});

// =========== ADMIN ROLES / PERMISSIONS ============
router.get('/admins', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { Admin } = await import('./mongodb/models');
    const admins = await Admin.find().select('-password').sort({ createdAt: -1 }).lean();
    res.json({ admins });
  } catch (error) {
    res.status(500).json({ error: 'فشل في جلب المديرين' });
  }
});

router.post('/admins', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { Admin } = await import('./mongodb/models');
    const bcrypt = await import('bcryptjs');
    const { username, password, fullName, email, role, permissions } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'اسم المستخدم وكلمة المرور مطلوبان' });
    const exists = await Admin.findOne({ username });
    if (exists) return res.status(400).json({ error: 'اسم المستخدم مستخدم بالفعل' });
    const hashed = await bcrypt.default.hash(password, 10);
    const admin = await Admin.create({
      username, password: hashed, fullName, email,
      role: role || 'admin', permissions: permissions || [],
      isActive: true,
    });
    const { password: _, ...adminData } = admin.toObject();
    res.status(201).json({ success: true, admin: adminData });
  } catch (error) {
    res.status(500).json({ error: 'فشل في إنشاء المدير' });
  }
});

router.put('/admins/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { Admin } = await import('./mongodb/models');
    const updates: any = { ...req.body };
    if (updates.password) {
      const bcrypt = await import('bcryptjs');
      updates.password = await bcrypt.default.hash(updates.password, 10);
    }
    delete updates._id;
    const admin = await Admin.findByIdAndUpdate(req.params.id, updates, { new: true }).select('-password');
    if (!admin) return res.status(404).json({ error: 'المدير غير موجود' });
    res.json({ success: true, admin });
  } catch (error) {
    res.status(500).json({ error: 'فشل في تحديث المدير' });
  }
});

router.delete('/admins/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { Admin } = await import('./mongodb/models');
    const adminSession = (req.session as any).admin;
    const target = await Admin.findById(req.params.id);
    if (!target) return res.status(404).json({ error: 'المدير غير موجود' });
    if (target.username === adminSession?.username) return res.status(400).json({ error: 'لا يمكنك حذف حسابك الحالي' });
    await Admin.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'فشل في حذف المدير' });
  }
});

// ─── QUESTION REPORTS ───
router.get('/question-reports', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { QuestionReport } = await import('./mongodb/models');
    const status = req.query.status as string;
    const filter: any = {};
    if (status && status !== 'all') filter.status = status;
    const reports = await QuestionReport.find(filter).sort({ createdAt: -1 }).limit(200);
    const pending = await QuestionReport.countDocuments({ status: 'pending' });
    res.json({ reports, pending });
  } catch (e) {
    res.status(500).json({ error: 'فشل في جلب البلاغات' });
  }
});

router.patch('/question-reports/:id', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { QuestionReport } = await import('./mongodb/models');
    const { status, adminNote, fixedQuestion } = req.body;
    const updated = await QuestionReport.findByIdAndUpdate(
      req.params.id,
      { status, adminNote, fixedQuestion, reviewedAt: new Date() },
      { new: true }
    );
    if (!updated) return res.status(404).json({ error: 'البلاغ غير موجود' });
    res.json({ success: true, report: updated });
  } catch (e) {
    res.status(500).json({ error: 'فشل في تحديث البلاغ' });
  }
});

// ─── USER STATS (for admin analytics panel) ───
router.get('/users/:userId/stats', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const fs = await import('fs');
    const { User } = await import('./mongodb/models');
    let user: any = await User.findById(req.params.userId)
      .select('-password -otpCode -otpExpiry -pinHash -totpSecret -recoveryPassphrase -resetPasswordToken -resetPasswordTokenExpiry -pushChallenge -pending2FAUserId -devices -webauthnCredentials')
      .lean()
      .catch(() => null);
    if (!user) {
      let users: any[] = [];
      try {
        users = JSON.parse(fs.default.readFileSync('attached_assets/user.json', 'utf8'));
      } catch {
        users = [];
      }
      user = users.find((candidate: any) => String(candidate.id) === req.params.userId);
    }
    if (!user) return res.status(404).json({ error: 'المستخدم غير موجود' });
    const { TestResult } = await import('./mongodb/models');
    const results = await TestResult.find({ userId: req.params.userId }).sort({ createdAt: -1 }).limit(50);
    const scoreOf = (result: any) => Number(result.totalScoreOutOf100 ?? result.percentage ?? result.score ?? 0);
    const scores = results.map(scoreOf).filter((score: number) => Number.isFinite(score) && score > 0);
    const avg = scores.length ? Math.round(scores.reduce((a: number, b: number) => a + b, 0) / scores.length) : 0;
    const verbal = results.filter((r: any) => r.examType === 'verbal');
    const quant = results.filter((r: any) => r.examType === 'quantitative');
    const avgVerbal = verbal.length ? Math.round(verbal.reduce((total: number, r: any) => total + Number(r.verbalPercent ?? scoreOf(r) ?? 0), 0) / verbal.length) : 0;
    const avgQuant = quant.length ? Math.round(quant.reduce((total: number, r: any) => total + Number(r.quantPercent ?? scoreOf(r) ?? 0), 0) / quant.length) : 0;
    res.json({ user, recentTests: results.slice(0, 10), avgScore: avg, avgVerbal, avgQuant, totalTests: results.length });
  } catch (e) {
    res.status(500).json({ error: 'فشل في جلب إحصائيات المستخدم' });
  }
});

// ─── NOTIFY SPECIFIC USER ───
router.post('/users/:userId/notify', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const { InAppNotification } = await import('./mongodb/models');
    const { title, message, type = 'info' } = req.body;
    if (!title || !message) return res.status(400).json({ error: 'العنوان والرسالة مطلوبان' });
    await InAppNotification.create({
      userId: req.params.userId,
      title,
      body: message,
      type,
      target: 'individual',
      isRead: false,
      createdAt: new Date(),
    });
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: 'فشل في إرسال الإشعار' });
  }
});

router.get('/geidea/transactions', requireAdminAuth, async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(String(req.query.limit || '25'), 10) || 25));
    const { Subscription } = await import('./mongodb/models');
    const [rows, total] = await Promise.all([
      Subscription.find({ paymentGateway: 'geidea' })
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Subscription.countDocuments({ paymentGateway: 'geidea' }),
    ]);
    const userIds = rows
      .map((payment: any) => String(payment.userId || ''))
      .filter((id: string) => mongoose.Types.ObjectId.isValid(id))
      .map((id: string) => new mongoose.Types.ObjectId(id));
    const users = userIds.length
      ? await User.find({ _id: { $in: userIds } })
          .select('fullName username email phone whatsappPhone')
          .lean()
      : [];
    const usersById = new Map(users.map((user: any) => [String(user._id), user]));
    const toIso = (value: unknown) => {
      if (!value) return null;
      const date = new Date(value as any);
      return Number.isNaN(date.getTime()) ? null : date.toISOString();
    };

    res.json({
      transactions: rows.map((payment: any) => {
        const user = usersById.get(String(payment.userId));
        return {
          id: String(payment._id),
          studentName: user?.fullName || user?.username || user?.email || String(payment.userId),
          studentEmail: user?.email || null,
          studentPhone: user?.whatsappPhone || user?.phone || null,
          plan: String(payment.type || ''),
          amount: Number(payment.price || 0),
          currency: String(payment.currency || 'SAR'),
          status: String(payment.paymentStatus || payment.status || 'pending'),
          providerStatus: payment.providerStatus || null,
          providerOrderId: payment.providerOrderId || null,
          merchantReferenceId: payment.providerMerchantReferenceId || null,
          invoiceNumber: subscriptionInvoiceNumber(payment),
          createdAt: toIso(payment.createdAt) || new Date().toISOString(),
          paidAt: toIso(payment.paidAt),
          refundedAt: toIso(payment.refundedAt),
          refundedAmount: Number(payment.refundedAmount || 0),
          refundReason: payment.refundReason || null,
        };
      }),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  } catch (error) {
    req.log.error({ error }, 'Could not list Geidea transactions');
    res.status(500).json({ error: 'تعذر جلب سجل مدفوعات Geidea' });
  }
});

router.post('/geidea/transactions/:id/refund', requireAdminAuth, async (req: Request, res: Response) => {
  const paymentId = String(req.params.id || '');
  const reason = String(req.body?.reason || '').trim();
  if (!mongoose.Types.ObjectId.isValid(paymentId)) {
    res.status(404).json({ error: 'عملية الدفع غير موجودة' });
    return;
  }
  if (reason.length < 3 || reason.length > 300) {
    res.status(400).json({ error: 'اكتب سبب الاسترداد (3 إلى 300 حرف)' });
    return;
  }
  if (!isGeideaConfigured()) {
    res.status(503).json({ error: 'إعدادات Geidea غير مكتملة' });
    return;
  }

  try {
    const { Subscription } = await import('./mongodb/models');
    const existing = await Subscription.findOne({
      _id: paymentId,
      paymentGateway: 'geidea',
    });
    if (!existing) {
      res.status(404).json({ error: 'عملية الدفع غير موجودة' });
      return;
    }
    if (existing.paymentStatus !== 'paid' || !existing.providerOrderId) {
      res.status(400).json({ error: 'لا يمكن استرداد هذه العملية أو أنها قيد المعالجة' });
      return;
    }
    const amount = Math.round((Number(existing.price || 0) - Number(existing.refundedAmount || 0)) * 100) / 100;
    if (!Number.isFinite(amount) || amount < 0.01) {
      res.status(400).json({ error: 'لا يوجد مبلغ متبقٍ لاسترداده' });
      return;
    }

    const requestedAt = new Date();
    const admin = (req as any).session?.admin;
    const reserved = await Subscription.findOneAndUpdate(
      {
        _id: existing._id,
        paymentStatus: 'paid',
        providerOrderId: existing.providerOrderId,
      },
      {
        $set: {
          paymentStatus: 'refund_pending',
          refundReason: reason,
          refundRequestedBy: String(admin?.adminId || admin?._id || 'admin'),
          refundRequestedAt: requestedAt,
          updatedAt: requestedAt,
        },
      },
      { new: true },
    );
    if (!reserved) {
      res.status(409).json({ error: 'تم بدء استرداد هذه العملية بالفعل' });
      return;
    }

    let providerResult: { refundedAmount: number; detailedStatus: string };
    try {
      providerResult = await refundGeideaOrder({
        orderId: String(reserved.providerOrderId),
        amount,
      });
    } catch (error) {
      await Subscription.updateOne(
        { _id: reserved._id, paymentStatus: 'refund_pending' },
        {
          $set: {
            paymentStatus: 'refund_failed',
            providerStatus: 'refund_result_unconfirmed',
            updatedAt: new Date(),
          },
        },
      );
      if (error instanceof GeideaConfigurationError) {
        res.status(503).json({ error: 'إعدادات Geidea غير مكتملة' });
        return;
      }
      req.log.error(
        {
          statusCode: error instanceof GeideaRequestError ? error.statusCode : undefined,
          responseCode: error instanceof GeideaRequestError ? error.responseCode : undefined,
          paymentId,
        },
        'Geidea did not confirm the refund',
      );
      res.status(502).json({ error: 'تعذر تأكيد الاسترداد لدى Geidea؛ راجع العملية قبل إعادة المحاولة' });
      return;
    }

    const completeRefund = providerResult.refundedAmount >= Number(reserved.price || 0) - 0.01;
    if (!completeRefund) {
      await Subscription.updateOne(
        { _id: reserved._id, paymentStatus: 'refund_pending' },
        {
          $set: {
            paymentStatus: 'refund_failed',
            refundedAmount: providerResult.refundedAmount,
            providerStatus: `partial_refund:${providerResult.detailedStatus}`,
            updatedAt: new Date(),
          },
        },
      );
      res.status(502).json({ error: 'أكدت Geidea استردادًا جزئيًا فقط؛ يلزم التحقق اليدوي' });
      return;
    }

    const refundedAt = new Date();
    const finalized = await Subscription.findOneAndUpdate(
      { _id: reserved._id, paymentStatus: 'refund_pending' },
      {
        $set: {
          paymentStatus: 'refunded',
          status: 'cancelled',
          refundedAmount: providerResult.refundedAmount,
          refundedAt,
          providerStatus: providerResult.detailedStatus,
          updatedAt: refundedAt,
        },
      },
      { new: true },
    );
    if (!finalized) {
      req.log.error({ paymentId }, 'Geidea refund succeeded but the payment ledger did not finalize');
      res.status(503).json({ error: 'قبلت Geidea الاسترداد لكن تعذر تحديث السجل؛ يلزم التحقق اليدوي' });
      return;
    }

    const endDate = new Date(reserved.endDate).toISOString().split('T')[0];
    const now = new Date();
    const userId = String(reserved.userId);
    const userIdCandidates: Array<string | mongoose.Types.ObjectId> = [userId];
    if (mongoose.Types.ObjectId.isValid(userId)) {
      userIdCandidates.push(new mongoose.Types.ObjectId(userId));
    }
    const remainingSubscription = await Subscription.findOne({
      userId: { $in: userIdCandidates },
      status: 'active',
      startDate: { $lte: now },
      endDate: { $gt: now },
    })
      .sort({ endDate: -1 })
      .lean();
    if (mongoose.Types.ObjectId.isValid(userId)) {
      await User.updateOne(
        {
          _id: new mongoose.Types.ObjectId(userId),
          'subscription.type': reserved.type,
          'subscription.endDate': endDate,
        },
        {
          $set: {
            'subscription.type': remainingSubscription?.type || 'free',
            'subscription.status': remainingSubscription ? 'active' : 'cancelled',
            'subscription.startDate': remainingSubscription
              ? new Date(remainingSubscription.startDate).toISOString().split('T')[0]
              : null,
            'subscription.endDate': remainingSubscription
              ? new Date(remainingSubscription.endDate).toISOString().split('T')[0]
              : null,
          },
        },
      ).catch((error) => {
        req.log.warn({ error, paymentId }, 'Could not update the user subscription summary after refund');
      });
    }

    res.json({
      success: true,
      paymentId,
      refundedAmount: providerResult.refundedAmount,
      status: 'refunded',
    });
  } catch (error) {
    req.log.error({ error, paymentId }, 'Could not refund Geidea transaction');
    res.status(500).json({ error: 'تعذر استرداد العملية' });
  }
});

export default router;
