import mongoose, { Schema, Document } from 'mongoose';
import { randomBytes } from 'node:crypto';
import { contractSchema } from './institutionModels';

export type UserRole = 'student' | 'parent' | 'teacher' | 'institution_admin' | 'system_admin' | 'support_admin';

export interface IUser extends Document {
  username: string;
  password: string;
  email?: string;
  phone?: string;
  fullName?: string;
  role: UserRole;
  institutionId?: mongoose.Types.ObjectId;
  points: number;
  level: number;
  deviceId?: string;
  trialUsed: boolean;
  trialStartDate?: Date;
  trialEndDate?: Date;
  lastTrialReset?: Date;
  lastVisit: Date;
  totalVisits: number;
  totalTestsTaken: number;
  totalStudyTime: number;
  activeStudySeconds: number;
  studyTimeHeartbeatAt?: Date;
  createdAt: Date;
  lastLogin: Date;
  isActive: boolean;
  isVerified: boolean;
  emailVerified: boolean;
  otpCode?: string;
  otpExpiry?: Date;
  freeTrialActivated: boolean;
  freeTrialEmail?: string;
  webauthnCredentials?: IWebAuthnCredential[];
  devices?: IRegisteredDevice[];
  avatar?: string;
  avatarMetadata?: Record<string, unknown>;
  bio?: string;
  pinHash?: string;
  totpSecret?: string;
  twoFactorEnabled?: boolean;
  twoFactorMethods?: string[];
  recoveryPassphrase?: string;
  pushChallenge?: { code: number; expiresAt: Date };
  pending2FAUserId?: string;
  resetPasswordToken?: string;
  resetPasswordTokenExpiry?: Date | string;
  telegramId?: string;
  telegramChatId?: number;
  whatsappPhone?: string;
  childIds?: string[];
  notifExamReminder?: boolean;
  notifWeeklyReport?: boolean;
  notifWhatsApp?: boolean;
  whatsappDailyFollowUpLastSent?: Date;
  weeklyReportLastSent?: Date;
  subscription?: {
    type: string;
    status: string;
    startDate?: string;
    endDate?: string;
    trialDays?: number;
    isPermanent?: boolean;
  };
  city?: string;
  academicTrack?: string;
  gradeLevel?: string;
  studyGoal?: string;
  targetScore?: number;
  officialScores?: {
    verbal?: number;
    quantitative?: number;
    program?: 'qudrat' | 'tahsili';
    updatedAt?: Date;
  };
  guardianPhone?: string;
  schoolReferenceNumber?: string;
  targetExamDate?: Date;
  securitySetupDone?: boolean;
  guestInvite?: {
    email: string;
    token: string;
    status: 'pending' | 'accepted';
    sentAt: Date;
    invitedUserId?: string;
  };
}

export interface IWebAuthnCredential {
  credentialID: string;
  credentialPublicKey: string;
  counter: number;
  deviceName?: string;
  createdAt: Date;
}

export interface IRegisteredDevice {
  deviceKey: string;
  label: string;
  ipHash: string;
  userAgent: string;
  firstSeenAt: Date;
  lastSeenAt: Date;
}

export interface ITeacherClass extends Document {
  teacherId: string;
  institutionId?: mongoose.Types.ObjectId;
  name: string;
  subject: string;
  program: 'qudrat' | 'tahsili' | 'general';
  gradeLevel?: string;
  description?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface ITeacherClassMembership extends Document {
  teacherId: string;
  classId: mongoose.Types.ObjectId;
  studentId: mongoose.Types.ObjectId;
  joinedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface IWhatsAppMessage extends Document {
  messageId: string;
  phone: string;
  senderName: string;
  content: string;
  direction: 'inbound' | 'outbound';
  createdAt: Date;
}

export interface IWhatsAppQuizSession extends Document {
  phone: string;
  userId: string;
  questionIds: string[];
  currentIndex: number;
  answers: {
    questionId: string;
    selectedIndex: number;
    correctIndex: number;
    isCorrect: boolean;
    messageId?: string;
  }[];
  status: 'active' | 'completed' | 'cancelled';
  startedAt: Date;
  completedAt?: Date;
}

const webAuthnCredentialSchema = new Schema<IWebAuthnCredential>({
  credentialID: { type: String, required: true },
  credentialPublicKey: { type: String, required: true },
  counter: { type: Number, default: 0 },
  deviceName: { type: String },
  createdAt: { type: Date, default: Date.now },
});

const registeredDeviceSchema = new Schema<IRegisteredDevice>({
  deviceKey: { type: String, required: true },
  label: { type: String, required: true },
  ipHash: { type: String, required: true },
  userAgent: { type: String, required: true },
  firstSeenAt: { type: Date, default: Date.now },
  lastSeenAt: { type: Date, default: Date.now },
}, { _id: false });

const teacherClassSchema = new Schema<ITeacherClass>({
  teacherId: { type: String, required: true, index: true },
  institutionId: { type: Schema.Types.ObjectId, ref: 'Institution', index: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  subject: { type: String, required: true, trim: true, maxlength: 120 },
  program: { type: String, enum: ['qudrat', 'tahsili', 'general'], default: 'qudrat', index: true },
  gradeLevel: { type: String, trim: true, maxlength: 80 },
  description: { type: String, trim: true, maxlength: 500 },
  isActive: { type: Boolean, default: true, index: true },
}, { timestamps: true });

teacherClassSchema.index({ teacherId: 1, name: 1 }, { unique: true });

const teacherClassMembershipSchema = new Schema<ITeacherClassMembership>({
  teacherId: { type: String, required: true, index: true },
  classId: { type: Schema.Types.ObjectId, ref: 'TeacherClass', required: true, index: true },
  studentId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  joinedAt: { type: Date, default: Date.now },
}, { timestamps: true });

teacherClassMembershipSchema.index({ classId: 1, studentId: 1 }, { unique: true });
teacherClassMembershipSchema.index({ teacherId: 1, studentId: 1 });

const whatsAppMessageSchema = new Schema<IWhatsAppMessage>({
  messageId: { type: String, required: true, unique: true },
  phone: { type: String, required: true, index: true },
  senderName: { type: String, required: true },
  content: { type: String, required: true },
  direction: { type: String, enum: ['inbound', 'outbound'], required: true },
  createdAt: { type: Date, default: Date.now, index: true },
});

const whatsAppQuizSessionSchema = new Schema<IWhatsAppQuizSession>({
  phone: { type: String, required: true, unique: true, index: true },
  userId: { type: String, required: true, index: true },
  questionIds: { type: [String], required: true },
  currentIndex: { type: Number, default: 0 },
  answers: [{
    questionId: { type: String, required: true },
    selectedIndex: { type: Number, required: true },
    correctIndex: { type: Number, required: true },
    isCorrect: { type: Boolean, required: true },
    messageId: { type: String, trim: true },
  }],
  status: { type: String, enum: ['active', 'completed', 'cancelled'], default: 'active', index: true },
  startedAt: { type: Date, default: Date.now },
  completedAt: { type: Date },
}, { timestamps: true });

const userSchema = new Schema<IUser>({
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  email: { type: String, sparse: true, index: true },
  phone: { type: String, sparse: true },
  fullName: { type: String },
  role: { type: String, enum: ['student', 'parent', 'teacher', 'institution_admin', 'system_admin', 'support_admin'], default: 'student' },
  institutionId: { type: Schema.Types.ObjectId, ref: 'Institution' },
  points: { type: Number, default: 0 },
  level: { type: Number, default: 1 },
  deviceId: { type: String },
  trialUsed: { type: Boolean, default: false },
  trialStartDate: { type: Date },
  trialEndDate: { type: Date },
  lastTrialReset: { type: Date },
  lastVisit: { type: Date, default: Date.now },
  totalVisits: { type: Number, default: 0 },
  totalTestsTaken: { type: Number, default: 0 },
  totalStudyTime: { type: Number, default: 0 },
  activeStudySeconds: { type: Number, default: 0, min: 0 },
  studyTimeHeartbeatAt: { type: Date },
  createdAt: { type: Date, default: Date.now },
  lastLogin: { type: Date, default: Date.now },
  isActive: { type: Boolean, default: true },
  isVerified: { type: Boolean, default: false },
  emailVerified: { type: Boolean, default: false },
  otpCode: { type: String },
  otpExpiry: { type: Date },
  freeTrialActivated: { type: Boolean, default: false },
  freeTrialEmail: { type: String },
  webauthnCredentials: { type: [webAuthnCredentialSchema], default: [] },
  devices: { type: [registeredDeviceSchema], default: [] },
  avatar: { type: String },
  avatarMetadata: { type: Schema.Types.Mixed },
  bio: { type: String },
  pinHash: { type: String },
  totpSecret: { type: String },
  twoFactorEnabled: { type: Boolean, default: false },
  twoFactorMethods: { type: [String], default: [] },
  recoveryPassphrase: { type: String },
  pushChallenge: { type: Schema.Types.Mixed },
  resetPasswordToken: { type: String },
  resetPasswordTokenExpiry: { type: Date },
  telegramId: { type: String, sparse: true },
  telegramChatId: { type: Number },
  whatsappPhone: { type: String },
  childIds: { type: [String], default: [] },
  notifExamReminder: { type: Boolean, default: true },
  notifWeeklyReport: { type: Boolean, default: true },
  notifWhatsApp: { type: Boolean, default: true },
  whatsappDailyFollowUpLastSent: { type: Date },
  weeklyReportLastSent: { type: Date },
  subscription: { type: Schema.Types.Mixed },
  city: { type: String },
  academicTrack: { type: String },
  gradeLevel: { type: String },
  studyGoal: { type: String },
  targetScore: { type: Number },
  officialScores: {
    verbal: { type: Number, min: 0, max: 100 },
    quantitative: { type: Number, min: 0, max: 100 },
    program: { type: String, enum: ['qudrat', 'tahsili'] },
    updatedAt: { type: Date },
  },
  // Student-product fields. Kept separate from legacy parent account links.
  guardianPhone: { type: String },
  schoolReferenceNumber: { type: String, trim: true, maxlength: 80 },
  targetExamDate: { type: Date },
  securitySetupDone: { type: Boolean, default: false },
  guestInvite: {
    type: {
      email: { type: String },
      token: { type: String },
      status: { type: String, enum: ['pending', 'accepted'], default: 'pending' },
      sentAt: { type: Date, default: Date.now },
      invitedUserId: { type: String },
    },
    default: undefined,
  },
});

export interface IInstitution extends Document {
  name: string;
  referenceCode?: string;
  nameEn?: string;
  type: 'school' | 'institute' | 'university';
  email: string;
  phone?: string;
  address?: string;
  city?: string;
  adminUserId?: mongoose.Types.ObjectId;
  ownerName?: string;
  ownerAccountPhone?: string;
  archivedAt?: Date;
  archivedBy?: string;
  maxStudents: number;
  maxTeachers: number;
  isActive: boolean;
  subscriptionType: 'basic' | 'premium' | 'enterprise';
  subscriptionEndDate?: Date;
  logo?: string;
  contract?: any;
  activatedAt?: Date;
  suspendedAt?: Date;
  memberRevision?: number;
  createdAt: Date;
  updatedAt: Date;
}

const institutionSchema = new Schema<IInstitution>({
  name: { type: String, required: true },
  referenceCode: {
    type: String,
    uppercase: true,
    trim: true,
    unique: true,
    sparse: true,
    default: () => randomBytes(5).toString('hex').toUpperCase(),
  },
  nameEn: { type: String },
  type: { type: String, enum: ['school', 'institute', 'university'], required: true },
  email: { type: String, required: true, unique: true },
  phone: { type: String },
  address: { type: String },
  city: { type: String },
  adminUserId: { type: Schema.Types.ObjectId, ref: 'User' },
  ownerName: String,
  ownerAccountPhone: String,
  archivedAt: Date,
  archivedBy: String,
  maxStudents: { type: Number, default: 100 },
  maxTeachers: { type: Number, default: 10 },
  isActive: { type: Boolean, default: true },
  subscriptionType: { type: String, enum: ['basic', 'premium', 'enterprise'], default: 'basic' },
  subscriptionEndDate: { type: Date },
  logo: { type: String },
  contract: { type: contractSchema },
  activatedAt: Date,
  suspendedAt: Date,
  memberRevision: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

export interface IAdmin extends Document {
  username: string;
  password: string;
  email: string;
  phone?: string;
  bootstrapClaim?: string;
  bootstrapSetupCompletedAt?: Date;
  bootstrapRecoveryAt?: Date;
  previewRecoveryAt?: Date;
  fullName: string;
  role: 'super_admin' | 'admin' | 'moderator';
  permissions: string[];
  createdAt: Date;
  lastLogin: Date;
  isActive: boolean;
}

const adminSchema = new Schema<IAdmin>({
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  phone: { type: String, sparse: true, unique: true },
  bootstrapClaim: { type: String, select: false },
  bootstrapSetupCompletedAt: { type: Date, default: undefined },
  bootstrapRecoveryAt: { type: Date, default: undefined },
  previewRecoveryAt: { type: Date, default: undefined },
  fullName: { type: String, required: true },
  role: { type: String, enum: ['super_admin', 'admin', 'moderator'], default: 'admin' },
  permissions: { type: [String], default: ['view_students', 'view_subscriptions'] },
  createdAt: { type: Date, default: Date.now },
  lastLogin: { type: Date, default: Date.now },
  isActive: { type: Boolean, default: true },
});
adminSchema.index(
  { bootstrapClaim: 1 },
  {
    unique: true,
    partialFilterExpression: { bootstrapClaim: 'replit-preview-first-admin' },
  },
);

export interface ISubscription extends Document {
  userId: mongoose.Types.ObjectId | string | number;
  type: 'free' | 'Pro' | 'Pro Life' | 'Pro Life Plus';
  status: 'pending' | 'active' | 'expired' | 'cancelled';
  startDate: Date;
  endDate: Date;
  autoRenew: boolean;
  paymentMethod?: 'bank' | 'stc' | 'manual' | 'paypal' | 'card' | 'wallet' | 'geidea';
  transactionId?: string;
  paymentGateway?: 'geidea';
  paymentStatus?: 'session_created' | 'pending' | 'paid' | 'failed' | 'refund_pending' | 'refund_failed' | 'refunded';
  planKey?: string;
  durationDays?: number;
  currency?: string;
  providerMerchantReferenceId?: string;
  providerSessionId?: string;
  providerNextCheckAt?: Date;
  providerOrderId?: string;
  providerStatus?: string;
  paidAt?: Date;
  billingSnapshot?: { name: string; email: string; phone: string };
  purchaseNotificationState?: "pending" | "sending" | "sent" | "failed" | "skipped";
  purchaseNotificationAttempts?: number;
  purchaseNotificationAttemptedAt?: Date;
  refundedAmount?: number;
  refundReason?: string;
  refundRequestedBy?: string;
  refundRequestedAt?: Date;
  refundedAt?: Date;
  transferReceiptUrl?: string;
  transferReceiptFilename?: string;
  transferReceiptMetadata?: Record<string, unknown>;
  price: number;
  notes?: string;
  approvedBy?: mongoose.Types.ObjectId;
  approvedAt?: Date;
  rejectionReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const subscriptionSchema = new Schema<ISubscription>({
  userId: { type: Schema.Types.Mixed, required: true, index: true },
  type: { type: String, enum: ['free', 'Pro', 'Pro Life', 'Pro Life Plus'], required: true },
  status: { type: String, enum: ['pending', 'active', 'expired', 'cancelled'], default: 'pending' },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  autoRenew: { type: Boolean, default: false },
  paymentMethod: { type: String, enum: ['bank', 'stc', 'manual', 'paypal', 'card', 'wallet', 'geidea'] },
  transactionId: { type: String },
  paymentGateway: { type: String, enum: ['geidea'] },
  paymentStatus: {
    type: String,
    enum: ['session_created', 'pending', 'paid', 'failed', 'refund_pending', 'refund_failed', 'refunded'],
  },
  planKey: { type: String },
  durationDays: { type: Number },
  currency: { type: String },
  providerMerchantReferenceId: { type: String },
  providerSessionId: { type: String },
  providerNextCheckAt: { type: Date },
  providerOrderId: { type: String },
  providerStatus: { type: String },
  paidAt: { type: Date },
  billingSnapshot: {
    name: { type: String },
    email: { type: String },
    phone: { type: String },
  },
  purchaseNotificationState: { type: String, enum: ["pending", "sending", "sent", "failed", "skipped"] },
  purchaseNotificationAttempts: { type: Number },
  purchaseNotificationAttemptedAt: { type: Date },
  refundedAmount: { type: Number, default: 0 },
  refundReason: { type: String },
  refundRequestedBy: { type: String },
  refundRequestedAt: { type: Date },
  refundedAt: { type: Date },
  transferReceiptUrl: { type: String },
  transferReceiptFilename: { type: String },
  transferReceiptMetadata: { type: Schema.Types.Mixed },
  price: { type: Number, required: true },
  notes: { type: String },
  approvedBy: { type: Schema.Types.ObjectId, ref: 'Admin' },
  approvedAt: { type: Date },
  rejectionReason: { type: String },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

subscriptionSchema.index({ providerMerchantReferenceId: 1 }, { unique: true, sparse: true });
subscriptionSchema.index({ paymentGateway: 1, paymentStatus: 1, createdAt: -1 });

export interface ITestResult extends Document {
  userId: string;
  program: 'qudrat' | 'tahsili' | 'general';
  subjectId?: string;
  testType: 'verbal' | 'quantitative' | 'qiyas' | 'custom' | 'paper_model' | 'standard' | 'free-verbal' | 'free-quantitative' | 'adaptive';
  testId?: string;
  testName?: string;
  institutionTestAssignmentId?: string;
  resultNotificationKey?: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced' | 'mixed';
  subcategory?: string;
  score: number;
  totalQuestions: number;
  correctAnswers: number;
  wrongAnswers: number;
  skippedQuestions: number;
  percentage: number;
  timeTaken: number;
  timeLimit?: number;
  pointsEarned: number;
  isOfficial: boolean;
  questionDetails?: any[];
  incorrectQuestions?: any[];
  weakAreas?: string[];
  strongAreas?: string[];
  completedAt: Date;
}

export interface IPaperExamAttempt extends Document {
  ownerUserId: string;
  title: string;
  program: 'qudrat' | 'tahsili';
  subjectId?: string;
  distribution: 'mixed' | 'verbal' | 'quantitative' | 'custom' | 'subject';
  totalQuestions: number;
  trialQuestions: number;
  timeLimitMinutes: number;
  startedAt: Date;
  expiresAt: Date;
  status: 'in_progress' | 'submitted';
  questions: Array<Record<string, unknown>>;
  answers: Record<string, number>;
  reviewQuestionNumbers: number[];
  result?: Record<string, unknown>;
  submittedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const testResultSchema = new Schema<ITestResult>({
  userId: { type: String, required: true, index: true },
  program: {
    type: String,
    enum: ['qudrat', 'tahsili', 'general'],
    default: 'general',
    index: true,
  },
  subjectId: { type: String, trim: true },
  testType: { type: String, enum: ['verbal', 'quantitative', 'qiyas', 'custom', 'paper_model', 'standard', 'free-verbal', 'free-quantitative', 'adaptive'], required: true },
  testId: { type: String },
  testName: { type: String },
  institutionTestAssignmentId: { type: String, index: true },
  resultNotificationKey: { type: String },
  difficulty: { type: String, enum: ['beginner', 'intermediate', 'advanced', 'mixed'], required: true },
  subcategory: { type: String },
  score: { type: Number, required: true },
  totalQuestions: { type: Number, required: true },
  correctAnswers: { type: Number, required: true },
  wrongAnswers: { type: Number, required: true },
  skippedQuestions: { type: Number, default: 0 },
  percentage: { type: Number, required: true },
  timeTaken: { type: Number, required: true },
  timeLimit: { type: Number },
  pointsEarned: { type: Number, default: 0 },
  isOfficial: { type: Boolean, default: false },
  questionDetails: { type: [Schema.Types.Mixed], default: [] },
  incorrectQuestions: { type: [Schema.Types.Mixed], default: [] },
  weakAreas: { type: [String], default: [] },
  strongAreas: { type: [String], default: [] },
  completedAt: { type: Date, default: Date.now },
});

testResultSchema.index({ userId: 1, completedAt: -1 });
testResultSchema.index({ completedAt: 1, userId: 1 });
testResultSchema.index({ userId: 1, testId: 1, completedAt: -1 });
testResultSchema.index({ userId: 1, program: 1, completedAt: -1 });
testResultSchema.pre('save', function () {
  this.$locals.resultNotificationNew = this.isNew;
});
testResultSchema.post('save', async function (result) {
  if (!this.$locals.resultNotificationNew) return;
  try {
    const { enqueueSavedTestResult } = await import('../services/examResultNotifications');
    await enqueueSavedTestResult(result);
  } catch { console.warn('[Exam result WhatsApp] result saved; notification enqueue will be retried'); }
});

const paperExamAttemptSchema = new Schema<IPaperExamAttempt>({
  ownerUserId: { type: String, required: true, index: true },
  title: { type: String, required: true, maxlength: 120 },
  program: { type: String, enum: ['qudrat', 'tahsili'], required: true, index: true },
  subjectId: { type: String, trim: true },
  distribution: { type: String, enum: ['mixed', 'verbal', 'quantitative', 'custom', 'subject'], required: true },
  totalQuestions: { type: Number, required: true, min: 10, max: 200 },
  trialQuestions: { type: Number, required: true, min: 0 },
  timeLimitMinutes: { type: Number, required: true, min: 30, max: 300 },
  startedAt: { type: Date, required: true, index: true },
  expiresAt: { type: Date, required: true, index: true },
  status: { type: String, enum: ['in_progress', 'submitted'], required: true, default: 'in_progress', index: true },
  questions: { type: [Schema.Types.Mixed] as any, required: true },
  answers: { type: Schema.Types.Mixed, default: {} },
  reviewQuestionNumbers: { type: [Number], default: [] },
  result: { type: Schema.Types.Mixed },
  submittedAt: { type: Date },
}, { timestamps: true });

paperExamAttemptSchema.index({ ownerUserId: 1, status: 1, startedAt: -1 });

export interface IQuestion extends Document {
  questionId: number;
  category: 'verbal' | 'quantitative' | 'general';
  subcategory: string;
  text: string;
  options: string[];
  correctOptionIndex: number;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  topic?: string;
  dialect?: string;
  keywords?: string[];
  section?: number;
  explanation?: string;
  studentTip?: string;
  answerStatus?: 'approved' | 'review';
  source?: {
    type: 'google_form' | 'manual' | 'generated';
    url?: string;
    formIndex?: number;
    formTitle?: string;
    questionId?: string;
    section?: string;
    subcategory?: string;
    passageLabel?: string;
    passageText?: string;
    videoTimestampSeconds?: number;
    videoTimestampInferred?: boolean;
    videoEndTimestampSeconds?: number;
    videoEndTimestampInferred?: boolean;
    videoTimingVerified?: boolean;
    videoTimingMethod?: string;
  };
  imageUrl?: string;
  imageUrls?: string[];
  imageOriginalUrl?: string;
  imageOriginalUrls?: string[];
  imageMetadata?: Record<string, unknown>;
  imageOriginalMetadata?: Record<string, unknown>;
  imageProcessing?: {
    status: 'processed' | 'original_only';
    backgroundRemoved: boolean;
    watermarkCleanupApplied: boolean;
    note?: string;
  };
  imageProcessings?: Array<{
    status: 'processed' | 'original_only';
    backgroundRemoved: boolean;
    watermarkCleanupApplied: boolean;
    note?: string;
  }>;
  createdAt: Date;
  updatedAt?: Date;
  createdBy?: string;
}

const questionSchema = new Schema<IQuestion>({
  questionId: { type: Number, required: true, index: true },
  category: { type: String, enum: ['verbal', 'quantitative', 'general'], required: true },
  subcategory: { type: String, default: 'عام' },
  text: { type: String, required: true },
  options: { type: [String], required: true },
  correctOptionIndex: { type: Number, required: true },
  difficulty: { type: String, enum: ['beginner', 'intermediate', 'advanced'], required: true },
  topic: { type: String, default: 'general' },
  dialect: { type: String, default: 'standard' },
  keywords: { type: [String], default: ['general'] },
  section: { type: Number, default: 1 },
  explanation: { type: String },
  studentTip: { type: String },
  answerStatus: { type: String, enum: ['approved', 'review'], default: 'approved', index: true },
  source: {
    type: {
      type: String,
      enum: ['google_form', 'manual', 'generated'],
    },
    url: { type: String },
    formIndex: { type: Number },
    formTitle: { type: String },
    questionId: { type: String },
    section: { type: String },
    subcategory: { type: String },
    passageLabel: { type: String },
    passageText: { type: String },
    videoTimestampSeconds: { type: Number, min: 0 },
    videoTimestampInferred: { type: Boolean },
    videoEndTimestampSeconds: { type: Number, min: 0 },
    videoEndTimestampInferred: { type: Boolean },
    videoTimingVerified: { type: Boolean },
    videoTimingMethod: { type: String },
  },
  imageUrl: { type: String },
  imageUrls: { type: [String], default: [] },
  imageOriginalUrl: { type: String },
  imageOriginalUrls: { type: [String], default: [] },
  imageMetadata: { type: Schema.Types.Mixed },
  imageOriginalMetadata: { type: Schema.Types.Mixed },
  imageProcessing: {
    status: { type: String, enum: ['processed', 'original_only'] },
    backgroundRemoved: { type: Boolean },
    watermarkCleanupApplied: { type: Boolean },
    note: { type: String },
  },
  imageProcessings: {
    type: [{
      status: { type: String, enum: ['processed', 'original_only'] },
      backgroundRemoved: { type: Boolean },
      watermarkCleanupApplied: { type: Boolean },
      note: { type: String },
    }],
    default: [],
  },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date },
  createdBy: { type: String },
});
questionSchema.index({ answerStatus: 1, category: 1, difficulty: 1, questionId: 1 });

export interface IChatMessage extends Document {
  fromUserId: string;
  fromUserName: string;
  fromUserRole: 'student' | 'admin';
  toUserId: string;
  content: string;
  isRead: boolean;
  createdAt: Date;
  attachmentUrl?: string;
}

const chatMessageSchema = new Schema<IChatMessage>({
  fromUserId: { type: String, required: true, index: true },
  fromUserName: { type: String, required: true },
  fromUserRole: { type: String, enum: ['student', 'admin'], required: true },
  toUserId: { type: String, required: true, index: true },
  content: { type: String, required: true },
  isRead: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
  attachmentUrl: { type: String },
});

export interface IActivityLog extends Document {
  userId: mongoose.Types.ObjectId;
  action: string;
  details?: any;
  ipAddress?: string;
  userAgent?: string;
  createdAt: Date;
}

const activityLogSchema = new Schema<IActivityLog>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  action: { type: String, required: true },
  details: { type: Schema.Types.Mixed },
  ipAddress: { type: String },
  userAgent: { type: String },
  createdAt: { type: Date, default: Date.now },
});

export interface ILeaderboardEntry extends Document {
  userId: mongoose.Types.ObjectId;
  totalPoints: number;
  currentRank: number;
  previousRank?: number;
  rankChange: 'up' | 'down' | 'stable';
  weeklyPoints: number;
  monthlyPoints: number;
  totalTests: number;
  averageScore: number;
  lastUpdated: Date;
}

const leaderboardEntrySchema = new Schema<ILeaderboardEntry>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  totalPoints: { type: Number, default: 0 },
  currentRank: { type: Number, required: true },
  previousRank: { type: Number },
  rankChange: { type: String, enum: ['up', 'down', 'stable'], default: 'stable' },
  weeklyPoints: { type: Number, default: 0 },
  monthlyPoints: { type: Number, default: 0 },
  totalTests: { type: Number, default: 0 },
  averageScore: { type: Number, default: 0 },
  lastUpdated: { type: Date, default: Date.now },
});

export interface IMonthlyLeaderboardAward extends Document {
  awardKey: string;
  monthKey: string;
  userId: string;
  username: string;
  rank: number;
  rewardType: 'wallet' | 'subscription';
  amount?: number;
  months?: number;
  status: 'pending' | 'applying' | 'applied' | 'failed';
  walletBalance?: number;
  subscriptionId?: mongoose.Types.ObjectId;
  appliedBy?: string;
  appliedAt?: Date;
  whatsappStatus: 'pending' | 'sending' | 'sent' | 'failed' | 'skipped';
  whatsappAttempts: number;
  whatsappUpdatedAt?: Date;
  leaseExpiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const monthlyLeaderboardAwardSchema = new Schema<IMonthlyLeaderboardAward>({
  awardKey: { type: String, required: true, unique: true },
  monthKey: { type: String, required: true, index: true },
  userId: { type: String, required: true, index: true },
  username: { type: String, required: true },
  rank: { type: Number, required: true, min: 1, max: 3 },
  rewardType: { type: String, enum: ['wallet', 'subscription'], required: true },
  amount: { type: Number, min: 0 },
  months: { type: Number, min: 1, max: 12 },
  status: { type: String, enum: ['pending', 'applying', 'applied', 'failed'], default: 'pending', index: true },
  walletBalance: { type: Number },
  subscriptionId: { type: Schema.Types.ObjectId, ref: 'Subscription' },
  appliedBy: { type: String },
  appliedAt: { type: Date },
  whatsappStatus: { type: String, enum: ['pending', 'sending', 'sent', 'failed', 'skipped'], default: 'pending', index: true },
  whatsappAttempts: { type: Number, default: 0 },
  whatsappUpdatedAt: { type: Date },
  leaseExpiresAt: { type: Date },
}, { timestamps: true });
monthlyLeaderboardAwardSchema.index({ monthKey: 1, userId: 1 }, { unique: true });

const monthlyLeaderboardReportSchema = new Schema<IMonthlyLeaderboardReport>({
  monthKey: { type: String, required: true, unique: true },
  year: { type: Number, required: true },
  month: { type: Number, required: true },
  status: { type: String, enum: ['sending', 'sent', 'failed'], required: true, index: true },
  attempts: { type: Number, default: 0 },
  sentAt: { type: Date },
  leaseExpiresAt: { type: Date },
  lastError: { type: String },
}, { timestamps: true });

export interface IMonthlyLeaderboardReport extends Document {
  monthKey: string;
  year: number;
  month: number;
  status: 'sending' | 'sent' | 'failed';
  attempts: number;
  sentAt?: Date;
  leaseExpiresAt?: Date;
  lastError?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IPaperModelResult extends Document {
  userId: mongoose.Types.ObjectId;
  modelId: number;
  modelNumber: number;
  verbalCorrect: number;
  verbalTotal: number;
  quantitativeCorrect: number;
  quantitativeTotal: number;
  verbalPercentage: number;
  quantitativePercentage: number;
  totalPercentage: number;
  completedAt: Date;
}

const paperModelResultSchema = new Schema<IPaperModelResult>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  modelId: { type: Number, required: true },
  modelNumber: { type: Number, required: true },
  verbalCorrect: { type: Number, required: true },
  verbalTotal: { type: Number, required: true },
  quantitativeCorrect: { type: Number, required: true },
  quantitativeTotal: { type: Number, required: true },
  verbalPercentage: { type: Number, required: true },
  quantitativePercentage: { type: Number, required: true },
  totalPercentage: { type: Number, required: true },
  completedAt: { type: Date, default: Date.now },
});

export interface IBadge extends Document {
  name: string;
  nameAr: string;
  description: string;
  icon: string;
  type: string;
  criteria: any;
  color: string;
  pointsBonus: number;
}

const badgeSchema = new Schema<IBadge>({
  name: { type: String, required: true, unique: true },
  nameAr: { type: String, required: true },
  description: { type: String, required: true },
  icon: { type: String, required: true },
  type: { type: String, required: true },
  criteria: { type: Schema.Types.Mixed, required: true },
  color: { type: String, default: '#FFD700' },
  pointsBonus: { type: Number, default: 0 },
});

export interface IUserBadge extends Document {
  userId: mongoose.Types.ObjectId;
  badgeId: mongoose.Types.ObjectId;
  earnedAt: Date;
  reason?: string;
}

const userBadgeSchema = new Schema<IUserBadge>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  badgeId: { type: Schema.Types.ObjectId, ref: 'Badge', required: true },
  earnedAt: { type: Date, default: Date.now },
  reason: { type: String },
});

export interface IFolder extends Document {
  userId: string;
  name: string;
  description?: string;
  color: string;
  icon: string;
  isDefault: boolean;
  createdAt: Date;
}

const folderSchema = new Schema<IFolder>({
  userId: { type: String, required: true },
  name: { type: String, required: true },
  description: { type: String },
  color: { type: String, default: '#4f46e5' },
  icon: { type: String, default: 'folder' },
  isDefault: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});

export interface IFolderQuestion extends Document {
  folderId: string;
  questionId: number;
  notes?: string;
  addedAt: Date;
}

const folderQuestionSchema = new Schema<IFolderQuestion>({
  folderId: { type: String, required: true },
  questionId: { type: Number, required: true },
  notes: { type: String },
  addedAt: { type: Date, default: Date.now },
});

export interface IInstitutionRequest extends Document {
  institutionName: string;
  responsibleName: string;
  phone: string;
  email: string;
  whatsapp: string;
  city: string;
  country: string;
  institutionType: 'school' | 'institute' | 'university' | 'training_center';
  studentsCount?: string;
  notes?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  rejectionReason?: string;
  createdAt: Date;
}

const institutionRequestSchema = new Schema<IInstitutionRequest>({
  institutionName: { type: String, required: true },
  responsibleName: { type: String, required: true },
  phone: { type: String, required: true },
  email: { type: String, required: true },
  whatsapp: { type: String, required: true },
  city: { type: String, required: true },
  country: { type: String, default: 'المملكة العربية السعودية' },
  institutionType: { type: String, enum: ['school', 'institute', 'university', 'training_center'], required: true },
  studentsCount: { type: String },
  notes: { type: String },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  reviewedBy: { type: Schema.Types.ObjectId, ref: 'Admin' },
  reviewedAt: { type: Date },
  rejectionReason: { type: String },
  createdAt: { type: Date, default: Date.now },
});

export interface ISectionResult {
  sectionIndex: number;
  questions: {
    questionId: string;
    studentAnswer: string | null;
    correctAnswer: string;
    isCorrect: boolean;
    isExperimental: boolean;
    isBookmarked: boolean;
    category: string;
  }[];
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  timeTakenSeconds: number;
}

export interface IExamBooking extends Document {
  userId: string;
  scheduledAt: Date;
  status: 'pending' | 'active' | 'completed' | 'cancelled';
  examType: 'qudrat_scientific' | 'qudrat_literary' | 'tahsili';
  sectionResults: ISectionResult[];
  totalScore: number;
  verbalScore: number;
  quantScore: number;
  totalScoreOutOf100: number;
  verbalPercent: number;
  quantPercent: number;
  totalQuestions: number;
  correctAnswers: number;
  wrongAnswers: number;
  skippedAnswers: number;
  completedAt?: Date;
  resultVisibleAt?: Date;
  resultSentByEmail: boolean;
  confirmationEmailSent: boolean;
  confirmationWhatsAppSent: boolean;
  reminderEmailSent: boolean;
  reminderWhatsAppSent: boolean;
  telegramReminderSent: boolean;
  pushReminder1hSent?: boolean;
  pushReminder24hSent?: boolean;
  startEmailSent: boolean;
  cheatingFlag: boolean;
  cheatingViolations: number;
  questionIds: string[];
  aiReviewDone: boolean;
  hasObjection?: boolean;
  objectionReason?: string;
  objectionAt?: Date;
  createdAt: Date;
}

const sectionResultSchema = new Schema<ISectionResult>({
  sectionIndex: { type: Number, required: true },
  questions: [{
    questionId: { type: String },
    studentAnswer: { type: String, default: null },
    correctAnswer: { type: String },
    isCorrect: { type: Boolean, default: false },
    isExperimental: { type: Boolean, default: false },
    isBookmarked: { type: Boolean, default: false },
    category: { type: String },
  }],
  correctCount: { type: Number, default: 0 },
  wrongCount: { type: Number, default: 0 },
  skippedCount: { type: Number, default: 0 },
  timeTakenSeconds: { type: Number, default: 0 },
}, { _id: false });

const examBookingSchema = new Schema<IExamBooking>({
  userId: { type: String, required: true, index: true },
  scheduledAt: { type: Date, required: true },
  status: { type: String, enum: ['pending', 'active', 'completed', 'cancelled'], default: 'pending' },
  examType: { type: String, enum: ['qudrat_scientific', 'qudrat_literary', 'tahsili'], default: 'qudrat_scientific' },
  sectionResults: { type: [sectionResultSchema], default: [] },
  totalScore: { type: Number, default: 0 },
  verbalScore: { type: Number, default: 0 },
  quantScore: { type: Number, default: 0 },
  totalScoreOutOf100: { type: Number, default: 0 },
  verbalPercent: { type: Number, default: 0 },
  quantPercent: { type: Number, default: 0 },
  totalQuestions: { type: Number, default: 125 },
  correctAnswers: { type: Number, default: 0 },
  wrongAnswers: { type: Number, default: 0 },
  skippedAnswers: { type: Number, default: 0 },
  completedAt: { type: Date },
  resultVisibleAt: { type: Date },
  resultSentByEmail: { type: Boolean, default: false },
  confirmationEmailSent: { type: Boolean, default: false },
  confirmationWhatsAppSent: { type: Boolean, default: false },
  reminderEmailSent: { type: Boolean, default: false },
  reminderWhatsAppSent: { type: Boolean, default: false },
  telegramReminderSent: { type: Boolean, default: false },
  pushReminder1hSent: { type: Boolean, default: false },
  pushReminder24hSent: { type: Boolean, default: false },
  startEmailSent: { type: Boolean, default: false },
  cheatingFlag: { type: Boolean, default: false },
  cheatingViolations: { type: Number, default: 0 },
  questionIds: { type: [String], default: [] },
  aiReviewDone: { type: Boolean, default: false },
  hasObjection: { type: Boolean, default: false },
  objectionReason: { type: String, default: '' },
  objectionAt: { type: Date },
  createdAt: { type: Date, default: Date.now },
});

export interface IQuestionHistory extends Document {
  userId: string;
  seenQuestionIds: string[];
  correctQuestionIds: string[];
  incorrectQuestionIds: string[];
  progressVersion: number;
  updatedAt: Date;
}

const questionHistorySchema = new Schema<IQuestionHistory>({
  userId: { type: String, required: true, unique: true, index: true },
  seenQuestionIds: { type: [String], default: [] },
  correctQuestionIds: { type: [String], default: [] },
  incorrectQuestionIds: { type: [String], default: [] },
  progressVersion: { type: Number, default: 0 },
  updatedAt: { type: Date, default: Date.now },
});

// ── EMPLOYEE MODEL ──────────────────────────────────────────────────────────
export interface IEmployee extends Document {
  fullName: string;
  email: string;
  phone?: string;
  role: string;
  department: string;
  salary: number;
  joinDate: Date;
  status: 'active' | 'inactive';
  permissions: string[];
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}
const employeeSchema = new Schema<IEmployee>({
  fullName: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  phone: { type: String },
  role: { type: String, required: true, default: 'موظف' },
  department: { type: String, required: true, default: 'عام' },
  salary: { type: Number, default: 0 },
  joinDate: { type: Date, default: Date.now },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  permissions: { type: [String], default: [] },
  notes: { type: String },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

// ── EXPENSE MODEL ────────────────────────────────────────────────────────────
export interface IExpense extends Document {
  title: string;
  amount: number;
  category: string;
  date: Date;
  description?: string;
  createdBy: string;
  createdAt: Date;
}
const expenseSchema = new Schema<IExpense>({
  title: { type: String, required: true },
  amount: { type: Number, required: true },
  category: { type: String, required: true, default: 'عام' },
  date: { type: Date, default: Date.now },
  description: { type: String },
  createdBy: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});

// ── TEST TEMPLATE MODEL ──────────────────────────────────────────────────────
export interface ITestTemplate extends Document {
  name: string;
  type: 'verbal' | 'quantitative' | 'mixed';
  difficulty: 'easy' | 'medium' | 'hard' | 'mixed';
  questionCount: number;
  timeLimit: number;
  subcategories: string[];
  isActive: boolean;
  isPro: boolean;
  description?: string;
  instructions?: string;
  order: number;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}
const testTemplateSchema = new Schema<ITestTemplate>({
  name: { type: String, required: true },
  type: { type: String, enum: ['verbal', 'quantitative', 'mixed'], required: true },
  difficulty: { type: String, enum: ['easy', 'medium', 'hard', 'mixed'], default: 'mixed' },
  questionCount: { type: Number, required: true, default: 20 },
  timeLimit: { type: Number, required: true, default: 30 },
  subcategories: { type: [String], default: [] },
  isActive: { type: Boolean, default: true },
  isPro: { type: Boolean, default: false },
  description: { type: String },
  instructions: { type: String },
  order: { type: Number, default: 0 },
  createdBy: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

// ── ANNOUNCEMENT MODEL ────────────────────────────────────────────────────────
export interface IAnnouncement extends Document {
  title: string;
  message: string;
  type: 'info' | 'warning' | 'success' | 'error' | 'promo';
  target: 'all' | 'pro' | 'free';
  isActive: boolean;
  expiresAt?: Date;
  link?: string;
  linkText?: string;
  createdBy: string;
  createdAt: Date;
}
const announcementSchema = new Schema<IAnnouncement>({
  title: { type: String, required: true },
  message: { type: String, required: true },
  type: { type: String, enum: ['info', 'warning', 'success', 'error', 'promo'], default: 'info' },
  target: { type: String, enum: ['all', 'pro', 'free'], default: 'all' },
  isActive: { type: Boolean, default: true },
  expiresAt: { type: Date },
  link: { type: String },
  linkText: { type: String },
  createdBy: { type: String, required: true },
  createdAt: { type: Date, default: Date.now },
});

// ── PLATFORM SETTING MODEL ────────────────────────────────────────────────────
export interface IPlatformSetting extends Document {
  key: string;
  value: any;
  label: string;
  type: 'text' | 'number' | 'boolean' | 'json' | 'color';
  category: string;
  description?: string;
  updatedBy: string;
  updatedAt: Date;
}
const platformSettingSchema = new Schema<IPlatformSetting>({
  key: { type: String, required: true, unique: true },
  value: { type: Schema.Types.Mixed },
  label: { type: String, required: true },
  type: { type: String, enum: ['text', 'number', 'boolean', 'json', 'color'], default: 'text' },
  category: { type: String, default: 'general' },
  description: { type: String },
  updatedBy: { type: String, default: 'admin' },
  updatedAt: { type: Date, default: Date.now },
});

// ── SUPPORT TICKET MODEL ──────────────────────────────────────────────────────
export interface ISupportTicket extends Document {
  userId?: any;
  userName: string;
  userEmail: string;
  userPhone?: string;
  requestId?: string;
  requestFingerprint?: string;
  whatsappNotificationStatus?: 'pending' | 'sending' | 'sent' | 'failed';
  whatsappAttempts?: number;
  whatsappNextAttemptAt?: Date;
  whatsappLockedUntil?: Date;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  adminNotes?: string;
  resolvedBy?: string;
  resolvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}
const supportTicketSchema = new Schema<ISupportTicket>({
  userId: { type: Schema.Types.Mixed },
  userName: { type: String, required: true },
  userEmail: { type: String, required: true },
  userPhone: { type: String },
  requestId: { type: String, unique: true, sparse: true },
  requestFingerprint: { type: String },
  whatsappNotificationStatus: { type: String, enum: ['pending', 'sending', 'sent', 'failed'] },
  whatsappAttempts: { type: Number, default: 0 },
  whatsappNextAttemptAt: { type: Date },
  whatsappLockedUntil: { type: Date },
  subject: { type: String, required: true },
  message: { type: String, required: true },
  status: { type: String, enum: ['open', 'in_progress', 'resolved', 'closed'], default: 'open' },
  priority: { type: String, enum: ['low', 'medium', 'high', 'urgent'], default: 'medium' },
  adminNotes: { type: String },
  resolvedBy: { type: String },
  resolvedAt: { type: Date },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});
supportTicketSchema.index({ whatsappNotificationStatus: 1, whatsappNextAttemptAt: 1 });

// ── IN-APP NOTIFICATION MODEL ─────────────────────────────────────────────────
export interface IInAppNotification extends Document {
  userId?: string;
  title: string;
  body: string;
  type: 'info' | 'success' | 'warning' | 'exam' | 'achievement' | 'event' | 'promo';
  icon?: string;
  link?: string;
  isRead: boolean;
  isGlobal: boolean;
  target: string;
  sentBy: string;
  readBy?: string[];
  createdAt: Date;
}
const inAppNotificationSchema = new Schema<IInAppNotification>({
  userId: { type: String },
  title: { type: String, required: true },
  body: { type: String, required: true },
  type: { type: String, enum: ['info','success','warning','exam','achievement','event','promo'], default: 'info' },
  icon: { type: String },
  link: { type: String },
  isRead: { type: Boolean, default: false },
  isGlobal: { type: Boolean, default: false },
  target: { type: String, default: 'global' },
  sentBy: { type: String, default: 'admin' },
  readBy: [{ type: String }],
  createdAt: { type: Date, default: Date.now },
});

// ── PUSH SUBSCRIPTION MODEL ───────────────────────────────────────────────────
export interface IPushSubscription extends Document {
  userId: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  createdAt: Date;
}
const pushSubscriptionSchema = new Schema<IPushSubscription>({
  userId: { type: String, required: true },
  endpoint: { type: String, required: true, unique: true },
  keys: {
    p256dh: { type: String, required: true },
    auth: { type: String, required: true },
  },
  createdAt: { type: Date, default: Date.now },
});

// ── GAME ROOM MODEL (Multiplayer Quizizz-style) ───────────────────────────────
export interface IGameParticipant {
  userId: string;
  username: string;
  avatar?: string;
  score: number;
  answers: Array<{ questionIndex: number; selectedAnswer: number; isCorrect: boolean; timeMs: number }>;
  joinedAt: Date;
  isReady: boolean;
  isOnline: boolean;
}

export interface IGameRoom extends Document {
  code: string;           // 6-char join code
  hostUserId: string;
  hostUsername: string;
  title: string;
  questions: Array<{ id: string; text: string; options: string[]; correctAnswer: number; type: string }>;
  questionCount: number;
  timePerQuestion: number; // seconds per question
  status: 'waiting' | 'starting' | 'playing' | 'finished';
  currentQuestion: number;
  participants: IGameParticipant[];
  isPublicEvent: boolean;  // platform-wide event created by admin
  maxParticipants: number;
  startedAt?: Date;
  endedAt?: Date;
  createdAt: Date;
  isScheduled: boolean;    // true = scheduled study room
  scheduledAt?: Date;      // when the session starts
  category?: string;       // question category (mixed/verbal/quantitative)
}
const gameRoomSchema = new Schema<IGameRoom>({
  code: { type: String, required: true, unique: true },
  hostUserId: { type: String, required: true },
  hostUsername: { type: String, required: true },
  title: { type: String, required: true },
  questions: [{
    id: String,
    text: String,
    options: [String],
    correctAnswer: Number,
    type: { type: String, default: 'multiple_choice' }
  }],
  questionCount: { type: Number, default: 10 },
  timePerQuestion: { type: Number, default: 30 },
  status: { type: String, enum: ['waiting','starting','playing','finished'], default: 'waiting' },
  currentQuestion: { type: Number, default: -1 },
  participants: [{
    userId: String,
    username: String,
    avatar: String,
    score: { type: Number, default: 0 },
    answers: [{ questionIndex: Number, selectedAnswer: Number, isCorrect: Boolean, timeMs: Number }],
    joinedAt: { type: Date, default: Date.now },
    isReady: { type: Boolean, default: false },
    isOnline: { type: Boolean, default: true },
  }],
  isPublicEvent: { type: Boolean, default: false },
  maxParticipants: { type: Number, default: 50 },
  startedAt: Date,
  endedAt: Date,
  createdAt: { type: Date, default: Date.now },
  isScheduled: { type: Boolean, default: false },
  scheduledAt: Date,
  category: { type: String, default: 'mixed' },
});

export const User = mongoose.model<IUser>('User', userSchema);
export const Institution = mongoose.model<IInstitution>('Institution', institutionSchema);
export const InstitutionRequest = mongoose.model<IInstitutionRequest>('InstitutionRequest', institutionRequestSchema);
export const Admin = mongoose.model<IAdmin>('Admin', adminSchema);
export const Subscription = mongoose.model<ISubscription>('Subscription', subscriptionSchema);
export const TestResult = mongoose.model<ITestResult>('TestResult', testResultSchema);
export const PaperExamAttempt = mongoose.models['PaperExamAttempt']
  ? mongoose.model<IPaperExamAttempt>('PaperExamAttempt')
  : mongoose.model<IPaperExamAttempt>('PaperExamAttempt', paperExamAttemptSchema);
export const Question = mongoose.model<IQuestion>('Question', questionSchema);

// ─── Tahsili scanned-book questions ─────────────────────────────────────────
// Kept in a separate collection so the existing Qudrat question categories
// (verbal/quantitative/general) remain backward compatible.
export type TahsiliSubject = 'رياضيات' | 'فيزياء' | 'كيمياء' | 'أحياء' | 'علم الأرض';
export type TahsiliDraftSubject = TahsiliSubject | 'مختلط';

export interface ITahsiliQuestion extends Document {
  questionId: number;
  sourceId?: string;
  sourceKey?: string;
  sourceOrdinal?: number;
  subject: TahsiliSubject;
  subcategory: string;
  text: string;
  options: string[];
  correctOptionIndex: number;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  topic?: string;
  explanation?: string;
  sourcePage: number;
  sourceQuestionNumber?: number;
  printedQuestionNumber?: number;
  sourceBlockIndex?: number;
  sourceImageObjectKey?: string;
  sourceBook: string;
  answerConfidence: 'verified' | 'review';
  reviewedBy?: string;
  reviewedAt?: Date;
  createdAt: Date;
  updatedAt?: Date;
}

const tahsiliQuestionSchema = new Schema<ITahsiliQuestion>({
  questionId: { type: Number, required: true, unique: true, index: true },
  sourceId: { type: String, trim: true, index: true },
  sourceKey: { type: String, trim: true },
  sourceOrdinal: { type: Number, min: 1 },
  subject: { type: String, enum: ['رياضيات', 'فيزياء', 'كيمياء', 'أحياء', 'علم الأرض'], required: true, index: true },
  subcategory: { type: String, default: 'عام', index: true },
  text: { type: String, required: true },
  options: { type: [String], required: true },
  correctOptionIndex: { type: Number, required: true, min: 0, max: 3 },
  difficulty: { type: String, enum: ['beginner', 'intermediate', 'advanced'], default: 'intermediate' },
  topic: { type: String, default: 'عام' },
  explanation: { type: String },
  sourcePage: { type: Number, required: true, index: true },
  sourceQuestionNumber: { type: Number },
  printedQuestionNumber: { type: Number },
  sourceBlockIndex: { type: Number, min: 1 },
  sourceImageObjectKey: { type: String, trim: true },
  sourceBook: { type: String, required: true },
  answerConfidence: { type: String, enum: ['verified', 'review'], default: 'review', index: true },
  reviewedBy: { type: String, trim: true },
  reviewedAt: { type: Date },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date },
});
tahsiliQuestionSchema.index({ subject: 1, sourcePage: 1, sourceQuestionNumber: 1 }, { unique: true, sparse: true });
tahsiliQuestionSchema.index({ sourceKey: 1 }, { unique: true, sparse: true });

export const TahsiliQuestion = mongoose.models['TahsiliQuestion']
  ? mongoose.model<ITahsiliQuestion>('TahsiliQuestion')
  : mongoose.model<ITahsiliQuestion>('TahsiliQuestion', tahsiliQuestionSchema);

export type TahsiliQuestionDraftStatus = 'pending_review' | 'approved' | 'rejected';
export interface ITahsiliQuestionDraft extends Document {
  sourceKey: string;
  sourceId: string;
  sourceOrdinal: number;
  questionId: number;
  subject: TahsiliDraftSubject;
  subcategory: string;
  text: string;
  options: string[];
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  topic?: string;
  explanation?: string;
  sourcePage: number;
  sourceQuestionNumber?: number;
  sourceBlockIndex: number;
  sourceImageObjectKey?: string;
  requiresImage?: boolean;
  sourceBook: string;
  status: TahsiliQuestionDraftStatus;
  reviewerNotes?: string;
  reviewedBy?: string;
  reviewedAt?: Date;
  publishedQuestionId?: number;
  createdAt: Date;
  updatedAt?: Date;
}

const tahsiliQuestionDraftSchema = new Schema<ITahsiliQuestionDraft>({
  sourceKey: { type: String, required: true, trim: true, unique: true },
  sourceId: { type: String, required: true, trim: true, index: true },
  sourceOrdinal: { type: Number, required: true, min: 1 },
  questionId: { type: Number, required: true, unique: true, index: true },
  subject: { type: String, enum: ['رياضيات', 'فيزياء', 'كيمياء', 'أحياء', 'علم الأرض', 'مختلط'], required: true, index: true },
  subcategory: { type: String, default: 'عام', index: true },
  text: { type: String, required: true, trim: true },
  options: { type: [String], required: true, validate: (value: string[]) => value.length === 4 },
  difficulty: { type: String, enum: ['beginner', 'intermediate', 'advanced'], default: 'intermediate' },
  topic: { type: String, default: 'عام' },
  explanation: { type: String, trim: true },
  sourcePage: { type: Number, required: true, min: 1, index: true },
  sourceQuestionNumber: { type: Number },
  sourceBlockIndex: { type: Number, required: true, min: 1 },
  sourceImageObjectKey: { type: String, trim: true },
  requiresImage: { type: Boolean, default: false },
  sourceBook: { type: String, required: true, trim: true },
  status: { type: String, enum: ['pending_review', 'approved', 'rejected'], default: 'pending_review', index: true },
  reviewerNotes: { type: String, trim: true, maxlength: 2000 },
  reviewedBy: { type: String, trim: true },
  reviewedAt: { type: Date },
  publishedQuestionId: { type: Number },
}, { timestamps: true });
tahsiliQuestionDraftSchema.index({ status: 1, subject: 1, sourceId: 1, sourcePage: 1 });

export const TahsiliQuestionDraft = mongoose.models['TahsiliQuestionDraft']
  ? mongoose.model<ITahsiliQuestionDraft>('TahsiliQuestionDraft')
  : mongoose.model<ITahsiliQuestionDraft>('TahsiliQuestionDraft', tahsiliQuestionDraftSchema);

export interface ITahsiliUnscoredPracticeQuestion {
  draftId: string;
  text: string;
  options: string[];
  subcategory: string;
  topic: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  sourceBook: string;
  sourcePage: number;
  sourceImageObjectKey?: string;
}

export interface ITahsiliUnscoredPracticeAnswer {
  draftId: string;
  selectedOptionIndex: number | null;
  responseTimeSeconds: number;
}

export interface ITahsiliUnscoredPracticeAttempt extends Document {
  attemptId: string;
  studentId: string;
  subject: string;
  label: string;
  startedAt: Date;
  timeLimitMinutes: number;
  questions: ITahsiliUnscoredPracticeQuestion[];
  answers: ITahsiliUnscoredPracticeAnswer[];
  state: 'in_progress' | 'completed';
  durationSeconds?: number;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const tahsiliUnscoredPracticeQuestionSchema = new Schema<ITahsiliUnscoredPracticeQuestion>({
  draftId: { type: String, required: true },
  text: { type: String, required: true },
  options: { type: [String], required: true },
  subcategory: { type: String, required: true },
  topic: { type: String, required: true },
  difficulty: { type: String, enum: ['beginner', 'intermediate', 'advanced'], required: true },
  sourceBook: { type: String, required: true },
  sourcePage: { type: Number, required: true, min: 1 },
  sourceImageObjectKey: { type: String },
}, { _id: false });

const tahsiliUnscoredPracticeAnswerSchema = new Schema<ITahsiliUnscoredPracticeAnswer>({
  draftId: { type: String, required: true },
  selectedOptionIndex: { type: Number, min: 0, max: 3, default: null },
  responseTimeSeconds: { type: Number, min: 0, max: 14400, default: 0 },
}, { _id: false });

const tahsiliUnscoredPracticeAttemptSchema = new Schema<ITahsiliUnscoredPracticeAttempt>({
  attemptId: { type: String, required: true, unique: true, index: true },
  studentId: { type: String, required: true, index: true },
  subject: { type: String, required: true, index: true },
  label: { type: String, required: true },
  startedAt: { type: Date, required: true },
  timeLimitMinutes: { type: Number, required: true, min: 1 },
  questions: { type: [tahsiliUnscoredPracticeQuestionSchema], required: true },
  answers: { type: [tahsiliUnscoredPracticeAnswerSchema], default: [] },
  state: { type: String, enum: ['in_progress', 'completed'], default: 'in_progress', index: true },
  durationSeconds: { type: Number, min: 0, max: 14400 },
  completedAt: { type: Date },
}, { timestamps: true });
tahsiliUnscoredPracticeAttemptSchema.index({ studentId: 1, completedAt: -1 });

export const TahsiliUnscoredPracticeAttempt = mongoose.models['TahsiliUnscoredPracticeAttempt']
  ? mongoose.model<ITahsiliUnscoredPracticeAttempt>('TahsiliUnscoredPracticeAttempt')
  : mongoose.model<ITahsiliUnscoredPracticeAttempt>(
    'TahsiliUnscoredPracticeAttempt',
    tahsiliUnscoredPracticeAttemptSchema,
  );

export const ChatMessage = mongoose.model<IChatMessage>('ChatMessage', chatMessageSchema);
export const ActivityLog = mongoose.model<IActivityLog>('ActivityLog', activityLogSchema);
export const LeaderboardEntry = mongoose.model<ILeaderboardEntry>('LeaderboardEntry', leaderboardEntrySchema);
export const MonthlyLeaderboardAward = mongoose.model<IMonthlyLeaderboardAward>(
  'MonthlyLeaderboardAward',
  monthlyLeaderboardAwardSchema,
);
export const MonthlyLeaderboardReport = mongoose.model<IMonthlyLeaderboardReport>(
  'MonthlyLeaderboardReport',
  monthlyLeaderboardReportSchema,
);
export const PaperModelResult = mongoose.model<IPaperModelResult>('PaperModelResult', paperModelResultSchema);
export const Badge = mongoose.model<IBadge>('Badge', badgeSchema);
export const UserBadge = mongoose.model<IUserBadge>('UserBadge', userBadgeSchema);
export const Folder = mongoose.model<IFolder>('Folder', folderSchema);
export const FolderQuestion = mongoose.model<IFolderQuestion>('FolderQuestion', folderQuestionSchema);
export const ExamBooking = mongoose.model<IExamBooking>('ExamBooking', examBookingSchema);
export const QuestionHistory = mongoose.model<IQuestionHistory>('QuestionHistory', questionHistorySchema);
export const Employee = mongoose.model<IEmployee>('Employee', employeeSchema);
export const Expense = mongoose.model<IExpense>('Expense', expenseSchema);
export const TestTemplate = mongoose.model<ITestTemplate>('TestTemplate', testTemplateSchema);
export const Announcement = mongoose.model<IAnnouncement>('Announcement', announcementSchema);
export const PlatformSetting = mongoose.model<IPlatformSetting>('PlatformSetting', platformSettingSchema);
export const SupportTicket = mongoose.model<ISupportTicket>('SupportTicket', supportTicketSchema);
export const InAppNotification = mongoose.model<IInAppNotification>('InAppNotification', inAppNotificationSchema);
export const PushSubscription = mongoose.model<IPushSubscription>('PushSubscription', pushSubscriptionSchema);
export const GameRoom = mongoose.model<IGameRoom>('GameRoom', gameRoomSchema);
export const TeacherClass = mongoose.models['TeacherClass']
  ? mongoose.model<ITeacherClass>('TeacherClass')
  : mongoose.model<ITeacherClass>('TeacherClass', teacherClassSchema);
export const TeacherClassMembership = mongoose.models['TeacherClassMembership']
  ? mongoose.model<ITeacherClassMembership>('TeacherClassMembership')
  : mongoose.model<ITeacherClassMembership>('TeacherClassMembership', teacherClassMembershipSchema);

// ─── QUESTION REPORT ───
export interface IQuestionReport extends Document {
  questionId: number | string;
  sourceType?: string;
  sourceQuestionId?: string;
  questionText: string;
  reportType: 'wrong_answer' | 'typo' | 'unclear' | 'missing_image' | 'other';
  description?: string;
  reportedBy?: string;
  reportedByUsername?: string;
  status: 'pending' | 'reviewed' | 'fixed' | 'dismissed';
  adminNote?: string;
  fixedQuestion?: string;
  createdAt: Date;
  reviewedAt?: Date;
}

const questionReportSchema = new Schema<IQuestionReport>({
  sourceType: String,
  sourceQuestionId: String,
  questionId: { type: Schema.Types.Mixed, required: true, index: true },
  questionText: { type: String, required: true },
  reportType: { type: String, enum: ['wrong_answer', 'typo', 'unclear', 'missing_image', 'other'], required: true },
  description: { type: String },
  reportedBy: { type: String },
  reportedByUsername: { type: String },
  status: { type: String, enum: ['pending', 'reviewed', 'fixed', 'dismissed'], default: 'pending' },
  adminNote: { type: String },
  fixedQuestion: { type: String },
  createdAt: { type: Date, default: Date.now },
  reviewedAt: { type: Date },
});

export const QuestionReport = mongoose.model<IQuestionReport>('QuestionReport', questionReportSchema);

// ─── WALLET ───
export interface IWalletTransaction extends Document {
  userId: string;
  type: 'credit' | 'debit' | 'transfer_in' | 'transfer_out';
  amount: number;
  description: string;
  balanceAfter?: number;
  ref?: string;
  fromUserId?: string;
  toUserId?: string;
  adminId?: string;
  createdAt: Date;
}

const walletTransactionSchema = new Schema<IWalletTransaction>({
  userId: { type: String, required: true, index: true },
  type: { type: String, enum: ['credit', 'debit', 'transfer_in', 'transfer_out'], required: true },
  amount: { type: Number, required: true },
  description: { type: String, required: true },
  balanceAfter: { type: Number },
  ref: { type: String },
  fromUserId: { type: String },
  toUserId: { type: String },
  adminId: { type: String },
  createdAt: { type: Date, default: Date.now },
});

export const WalletTransaction = mongoose.model<IWalletTransaction>('WalletTransaction', walletTransactionSchema);

export interface IWallet extends Document {
  userId: string;
  username: string;
  balance: number;
  totalEarned: number;
  appliedRewardKeys: string[];
  updatedAt: Date;
}

const walletSchema = new Schema<IWallet>({
  userId: { type: String, required: true, unique: true, index: true },
  username: { type: String, default: '' },
  balance: { type: Number, default: 0 },
  totalEarned: { type: Number, default: 0 },
  appliedRewardKeys: { type: [String], default: [] },
  updatedAt: { type: Date, default: Date.now },
});

export const Wallet = mongoose.model<IWallet>('Wallet', walletSchema);

export interface IWalletGiftPurchase extends Document {
  requestKey: string;
  buyerUserId: string;
  recipientUserId: string;
  subscriptionId: mongoose.Types.ObjectId;
  planKey: string;
  planType: string;
  amount: number;
  createdAt: Date;
}

const walletGiftPurchaseSchema = new Schema<IWalletGiftPurchase>({
  requestKey: { type: String, required: true },
  buyerUserId: { type: String, required: true, index: true },
  recipientUserId: { type: String, required: true, index: true },
  subscriptionId: { type: Schema.Types.ObjectId, ref: 'Subscription', required: true },
  planKey: { type: String, required: true },
  planType: { type: String, required: true },
  amount: { type: Number, required: true, min: 0 },
  createdAt: { type: Date, default: Date.now },
});
walletGiftPurchaseSchema.index({ buyerUserId: 1, requestKey: 1 }, { unique: true });

export const WalletGiftPurchase = mongoose.model<IWalletGiftPurchase>(
  'WalletGiftPurchase',
  walletGiftPurchaseSchema,
);

export interface IWalletTopUpPayment extends Document {
  requestKey: string;
  userId: string;
  amount: number;
  currency: string;
  status: 'pending' | 'paid' | 'failed';
  paymentStatus: 'session_created' | 'pending' | 'paid' | 'failed';
  providerMerchantReferenceId: string;
  providerSessionId?: string;
  providerOrderId?: string;
  providerStatus?: string;
  providerNextCheckAt?: Date;
  paidAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const walletTopUpPaymentSchema = new Schema<IWalletTopUpPayment>({
  requestKey: { type: String, required: true },
  userId: { type: String, required: true, index: true },
  amount: { type: Number, required: true, min: 0.01 },
  currency: { type: String, required: true, default: 'SAR' },
  status: { type: String, enum: ['pending', 'paid', 'failed'], default: 'pending' },
  paymentStatus: { type: String, enum: ['session_created', 'pending', 'paid', 'failed'], default: 'session_created' },
  providerMerchantReferenceId: { type: String, required: true, unique: true },
  providerSessionId: { type: String },
  providerOrderId: { type: String },
  providerStatus: { type: String },
  providerNextCheckAt: { type: Date },
  paidAt: { type: Date },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});
walletTopUpPaymentSchema.index({ userId: 1, requestKey: 1 }, { unique: true });
walletTopUpPaymentSchema.index({ status: 1, paymentStatus: 1, providerNextCheckAt: 1 });

export const WalletTopUpPayment = mongoose.model<IWalletTopUpPayment>(
  'WalletTopUpPayment',
  walletTopUpPaymentSchema,
);

// ─── SEASONAL EXAM ───
export interface ISeasonalExam extends Document {
  title: string;
  description?: string;
  occasion: string;
  examType: 'verbal' | 'quantitative' | 'mixed';
  questions: { text: string; options: string[]; correctAnswer: number; explanation?: string }[];
  questionCount: number;
  timeLimit: number;
  startDate: Date;
  endDate: Date;
  allowBooking: boolean;
  bookingDeadline?: Date;
  maxParticipants?: number;
  isActive: boolean;
  prize?: string;
  prizeAmount?: number;
  createdBy?: string;
  createdAt: Date;
}

const seasonalExamSchema = new Schema<ISeasonalExam>({
  title: { type: String, required: true },
  description: { type: String },
  occasion: { type: String, required: true },
  examType: { type: String, enum: ['verbal', 'quantitative', 'mixed'], default: 'mixed' },
  questions: [{
    text: { type: String, required: true },
    options: [{ type: String }],
    correctAnswer: { type: Number, required: true },
    explanation: { type: String },
  }],
  questionCount: { type: Number, default: 0 },
  timeLimit: { type: Number, default: 30 },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
  allowBooking: { type: Boolean, default: true },
  bookingDeadline: { type: Date },
  maxParticipants: { type: Number },
  isActive: { type: Boolean, default: true },
  prize: { type: String },
  prizeAmount: { type: Number },
  createdBy: { type: String },
  createdAt: { type: Date, default: Date.now },
});

export const SeasonalExam = mongoose.model<ISeasonalExam>('SeasonalExam', seasonalExamSchema);

export interface ISeasonalExamBooking extends Document {
  examId: mongoose.Types.ObjectId | string;
  userId: string;
  username: string;
  bookedAt: Date;
  attended: boolean;
  score?: number;
}

const seasonalExamBookingSchema = new Schema<ISeasonalExamBooking>({
  examId: { type: Schema.Types.ObjectId, ref: 'SeasonalExam', required: true, index: true },
  userId: { type: String, required: true },
  username: { type: String, default: '' },
  bookedAt: { type: Date, default: Date.now },
  attended: { type: Boolean, default: false },
  score: { type: Number },
});

seasonalExamBookingSchema.index({ examId: 1, userId: 1 }, { unique: true });
export const SeasonalExamBooking = mongoose.model<ISeasonalExamBooking>('SeasonalExamBooking', seasonalExamBookingSchema);

// ===== Daily Study Goal =====
export interface IDailyGoal extends Document {
  userId: string;
  targetQuestions: number;
  updatedAt: Date;
}
const dailyGoalSchema = new Schema<IDailyGoal>({
  userId: { type: String, required: true, unique: true, index: true },
  targetQuestions: { type: Number, default: 20, enum: [5, 10, 20, 30, 50] },
  updatedAt: { type: Date, default: Date.now },
});
export const DailyGoal = mongoose.model<IDailyGoal>('DailyGoal', dailyGoalSchema);

// ===== Daily Progress (one doc per user per day) =====
export interface IDailyProgress extends Document {
  userId: string;
  date: string;
  questionsAnswered: number;
  goalTarget: number;
  completedGoal: boolean;
  verifiedQuestionsAnswered?: number;
  verifiedQuestionIds?: string[];
  verifiedGoalTarget?: number;
  verifiedGoalCompleted?: boolean;
  updatedAt: Date;
}
const dailyProgressSchema = new Schema<IDailyProgress>({
  userId: { type: String, required: true, index: true },
  date: { type: String, required: true },
  questionsAnswered: { type: Number, default: 0 },
  goalTarget: { type: Number, default: 20 },
  completedGoal: { type: Boolean, default: false },
  verifiedQuestionsAnswered: { type: Number, default: 0, min: 0 },
  verifiedQuestionIds: { type: [String], default: [] },
  verifiedGoalTarget: { type: Number, default: 20 },
  verifiedGoalCompleted: { type: Boolean, default: false },
  updatedAt: { type: Date, default: Date.now },
});
dailyProgressSchema.index({ userId: 1, date: 1 }, { unique: true });
export const DailyProgress = mongoose.model<IDailyProgress>('DailyProgress', dailyProgressSchema);

// ===== Adaptive Testing Profile =====
export interface ISubcategoryAbility {
  subcategory: string;
  category: string;
  ability: number;
  totalSeen: number;
  correct: number;
}

export interface IAdaptiveProfile extends Document {
  userId: string;
  abilities: ISubcategoryAbility[];
  updatedAt: Date;
}

const adaptiveProfileSchema = new Schema<IAdaptiveProfile>({
  userId: { type: String, required: true, unique: true, index: true },
  abilities: [{
    subcategory: { type: String, required: true },
    category: { type: String, required: true },
    ability: { type: Number, default: 0 },
    totalSeen: { type: Number, default: 0 },
    correct: { type: Number, default: 0 },
  }],
  updatedAt: { type: Date, default: Date.now },
});

export const AdaptiveProfile = mongoose.model<IAdaptiveProfile>('AdaptiveProfile', adaptiveProfileSchema);

// ===== Error Log (per-question wrong answer tracking) =====
export interface IErrorLog extends Document {
  userId: string;
  questionId: number;
  questionText: string;
  subcategory: string;
  category: string;
  difficulty: string;
  selectedOptionIndex: number;
  selectedOptionText: string;
  correctOptionIndex: number;
  correctOptionText: string;
  source: string;
  timestamp: Date;
}

const errorLogSchema = new Schema<IErrorLog>({
  userId: { type: String, required: true, index: true },
  questionId: { type: Number, required: true },
  questionText: { type: String, default: '' },
  subcategory: { type: String, required: true },
  category: { type: String, required: true },
  difficulty: { type: String, default: 'intermediate' },
  selectedOptionIndex: { type: Number, required: true },
  selectedOptionText: { type: String, default: '' },
  correctOptionIndex: { type: Number, required: true },
  correctOptionText: { type: String, default: '' },
  source: { type: String, default: 'adaptive' },
  timestamp: { type: Date, default: Date.now, index: true },
});

errorLogSchema.index({ userId: 1, timestamp: -1 });
errorLogSchema.index({ userId: 1, subcategory: 1 });

export const ErrorLog = mongoose.model<IErrorLog>('ErrorLog', errorLogSchema);

// ── Pending OTP Store (replaces in-memory Map) ───────────────────────────────
export interface IPendingOTP extends Document {
  email: string;
  otp: string;
  fullName: string;
  phone?: string;
  expiry: Date;
  createdAt: Date;
}

const pendingOTPSchema = new Schema<IPendingOTP>({
  email: { type: String, required: true, index: true },
  otp: { type: String, required: true },
  fullName: { type: String, required: true },
  phone: { type: String },
  expiry: { type: Date, required: true },
  createdAt: { type: Date, default: Date.now },
});

pendingOTPSchema.index({ expiry: 1 }, { expireAfterSeconds: 0 });

export const PendingOTP = mongoose.models['PendingOTP']
  ? mongoose.model<IPendingOTP>('PendingOTP')
  : mongoose.model<IPendingOTP>('PendingOTP', pendingOTPSchema);

// ─── QODRATAK CARD (قدراتك باي) ───
export interface IQodratakCard extends Document {
  userId: string;
  cardholderName: string;
  cardNumber: string;
  isActivated: boolean;
  pin?: string;
  createdAt: Date;
  activatedAt?: Date;
}

const qodratakCardSchema = new Schema<IQodratakCard>({
  userId: { type: String, required: true, unique: true, index: true },
  cardholderName: { type: String, required: true },
  cardNumber: { type: String, required: true, unique: true, index: true },
  isActivated: { type: Boolean, default: false },
  pin: { type: String },
  createdAt: { type: Date, default: Date.now },
  activatedAt: { type: Date },
});

export const QodratakCard = mongoose.models['QodratakCard']
  ? mongoose.model<IQodratakCard>('QodratakCard')
  : mongoose.model<IQodratakCard>('QodratakCard', qodratakCardSchema);

// ─── CARD PAYMENT PENDING ───
export interface ICardPayment extends Document {
  payerUserId: string;
  cardNumber: string;
  cardOwnerUserId: string;
  cardOwnerEmail: string;
  amount: number;
  description: string;
  otp: string;
  expiry: Date;
  createdAt: Date;
}

const cardPaymentSchema = new Schema<ICardPayment>({
  payerUserId: { type: String, required: true },
  cardNumber: { type: String, required: true },
  cardOwnerUserId: { type: String, required: true },
  cardOwnerEmail: { type: String, required: true },
  amount: { type: Number, required: true },
  description: { type: String, default: 'دفع عبر قدراتك باي' },
  otp: { type: String, required: true },
  expiry: { type: Date, required: true },
  createdAt: { type: Date, default: Date.now },
});

cardPaymentSchema.index({ expiry: 1 }, { expireAfterSeconds: 0 });

export const CardPayment = mongoose.models['CardPayment']
  ? mongoose.model<ICardPayment>('CardPayment')
  : mongoose.model<ICardPayment>('CardPayment', cardPaymentSchema);

export const WhatsAppMessage = mongoose.models['WhatsAppMessage']
  ? mongoose.model<IWhatsAppMessage>('WhatsAppMessage')
  : mongoose.model<IWhatsAppMessage>('WhatsAppMessage', whatsAppMessageSchema);

export const WhatsAppQuizSession = mongoose.models['WhatsAppQuizSession']
  ? mongoose.model<IWhatsAppQuizSession>('WhatsAppQuizSession')
  : mongoose.model<IWhatsAppQuizSession>('WhatsAppQuizSession', whatsAppQuizSessionSchema);

// ─── Student product content and reviews (additive collections) ─────────────
export type StudentProgram = 'qudrat' | 'tahsili';
export type FoundationSectionType =
  | 'INTRO'
  | 'CONCEPT'
  | 'RULE'
  | 'EXAMPLE'
  | 'NOTE'
  | 'WARNING'
  | 'SUMMARY'
  | 'PRACTICE';
export interface IFoundationContentSection {
  id: string;
  type: FoundationSectionType;
  title?: string;
  body?: string;
  problem?: string;
  thinking?: string;
  solution?: string;
  why?: string;
}
export interface IFoundationAttachment {
  id: string;
  type: 'pdf';
  title: string;
  url: string;
  originalName: string;
  contentType: 'application/pdf';
  bytes?: number;
}
export interface IFoundationQuiz {
  title: string;
  instructions?: string;
  questionIds: mongoose.Types.ObjectId[];
  passingScore: number;
  timeLimitMinutes?: number;
  scoringMode?: 'scored' | 'unscored';
}
const foundationQuizSchema = new Schema<IFoundationQuiz>({
  title: { type: String, required: true, trim: true, maxlength: 160 },
  instructions: { type: String, trim: true, maxlength: 500 },
  questionIds: [{ type: Schema.Types.ObjectId, ref: 'Question', required: true }],
  passingScore: { type: Number, min: 0, max: 100, default: 60 },
  timeLimitMinutes: { type: Number, min: 1, max: 180 },
  scoringMode: { type: String, enum: ['scored', 'unscored'], default: 'scored' },
}, { _id: false });
export interface IFoundationContent extends Document {
  program: StudentProgram; title: string; description: string; videoUrl: string;
  questionSolutionVideoUrl?: string;
  thumbnailUrl?: string; order: number; published: boolean; linkedQuizRoute?: string;
  durationMinutes?: number; subjectId?: string; taxonomyNodeId?: string;
  sections?: IFoundationContentSection[]; attachments?: IFoundationAttachment[];
  version: number; publishedAt?: Date;
  quiz?: IFoundationQuiz; createdAt: Date; updatedAt: Date;
}
const foundationContentSectionSchema = new Schema<IFoundationContentSection>({
  id: { type: String, required: true, trim: true },
  type: {
    type: String,
    enum: ['INTRO', 'CONCEPT', 'RULE', 'EXAMPLE', 'NOTE', 'WARNING', 'SUMMARY', 'PRACTICE'],
    required: true,
  },
  title: { type: String, trim: true, maxlength: 200 },
  body: { type: String, trim: true, maxlength: 10000 },
  problem: { type: String, trim: true, maxlength: 5000 },
  thinking: { type: String, trim: true, maxlength: 5000 },
  solution: { type: String, trim: true, maxlength: 5000 },
  why: { type: String, trim: true, maxlength: 5000 },
}, { _id: false });
const foundationAttachmentSchema = new Schema<IFoundationAttachment>({
  id: { type: String, required: true, trim: true },
  type: { type: String, enum: ['pdf'], required: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  url: { type: String, required: true, trim: true },
  originalName: { type: String, required: true, trim: true, maxlength: 255 },
  contentType: { type: String, enum: ['application/pdf'], required: true },
  bytes: { type: Number, min: 0 },
}, { _id: false });
const foundationContentSchema = new Schema<IFoundationContent>({
  program: { type: String, enum: ['qudrat', 'tahsili'], required: true, index: true },
  title: { type: String, required: true, trim: true },
  description: { type: String, required: true, trim: true },
  videoUrl: { type: String, trim: true, default: '' },
  questionSolutionVideoUrl: { type: String, trim: true, default: '' },
  thumbnailUrl: { type: String, trim: true },
  order: { type: Number, required: true, min: 0, index: true },
  published: { type: Boolean, default: false, index: true },
  linkedQuizRoute: { type: String, trim: true },
  durationMinutes: { type: Number, min: 0 },
  subjectId: { type: String, trim: true, index: true },
  taxonomyNodeId: { type: String, trim: true, index: true },
  sections: { type: [foundationContentSectionSchema], default: [] },
  attachments: { type: [foundationAttachmentSchema], default: [] },
  version: { type: Number, min: 1, default: 1 },
  publishedAt: { type: Date },
  quiz: { type: foundationQuizSchema },
}, { timestamps: true });
foundationContentSchema.index({ program: 1, published: 1, order: 1 });

export interface IPlatformReview extends Document {
  userId: mongoose.Types.ObjectId; rating: number; text: string;
  publishConsent?: boolean;
  status: 'pending' | 'approved' | 'rejected'; featured: boolean;
  adminReply?: string; createdAt: Date; updatedAt: Date;
}
const platformReviewSchema = new Schema<IPlatformReview>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  publishConsent: Boolean,
  rating: { type: Number, required: true, min: 1, max: 5 },
  text: { type: String, required: true, trim: true, maxlength: 2000 },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
  featured: { type: Boolean, default: false, index: true },
  adminReply: { type: String, trim: true, maxlength: 2000 },
}, { timestamps: true });
platformReviewSchema.index({ status: 1, featured: -1, createdAt: -1 });

export const FoundationContent = mongoose.models['FoundationContent']
  ? mongoose.model<IFoundationContent>('FoundationContent')
  : mongoose.model<IFoundationContent>('FoundationContent', foundationContentSchema);
export const PlatformReview = mongoose.models['PlatformReview']
  ? mongoose.model<IPlatformReview>('PlatformReview')
  : mongoose.model<IPlatformReview>('PlatformReview', platformReviewSchema);

// ─── Adaptive learning foundation (additive collections) ────────────────────
export interface IDiagnosticAttempt extends Document {
  userId: string;
  program: StudentProgram;
  questionIds: mongoose.Types.ObjectId[];
  questionRefs?: Array<{
    questionId: string;
    sourceType: 'legacy_json';
    areaKey: string;
    areaLabel: string;
    subjectId: string;
    difficulty: 'beginner' | 'intermediate' | 'advanced';
  }>;
  status: 'active' | 'submitting' | 'completed' | 'expired';
  expiresAt: Date;
  startedAt: Date;
  completedAt?: Date;
}

const diagnosticQuestionRefSchema = new Schema({
  questionId: { type: String, required: true },
  sourceType: { type: String, enum: ['legacy_json'], required: true },
  areaKey: { type: String, required: true },
  areaLabel: { type: String, required: true },
  subjectId: { type: String, required: true },
  difficulty: { type: String, enum: ['beginner', 'intermediate', 'advanced'], required: true },
}, { _id: false });

const diagnosticAttemptSchema = new Schema<IDiagnosticAttempt>({
  userId: { type: String, required: true, index: true },
  program: { type: String, enum: ['qudrat', 'tahsili'], required: true, index: true },
  questionIds: [{ type: Schema.Types.ObjectId, ref: 'Question', required: true }],
  questionRefs: { type: [diagnosticQuestionRefSchema], default: [] },
  status: { type: String, enum: ['active', 'submitting', 'completed', 'expired'], default: 'active', index: true },
  expiresAt: { type: Date, required: true },
  startedAt: { type: Date, default: Date.now },
  completedAt: { type: Date },
});

diagnosticAttemptSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
diagnosticAttemptSchema.index({ userId: 1, program: 1, startedAt: -1 });

export type LearningDataConfidence = 'LOW' | 'MEDIUM' | 'HIGH';

export interface IObservedPerformance {
  attempts: number;
  correctAttempts: number;
  wrongAttempts: number;
  accuracy: number;
  averageResponseTime: number;
  responseTimeTotalSeconds: number;
  lastAttemptAt?: Date;
  lastCorrectAt?: Date;
  lastWrongAt?: Date;
}

export interface ILearningSkillSummary {
  key: string;
  label: string;
  category: 'verbal' | 'quantitative';
  totalQuestions: number;
  correctAnswers: number;
  percentage: number;
}

export interface IFoundationPlacementAreaResult {
  key: string;
  label: string;
  subjectId: string;
  totalQuestions: number;
  correctAnswers: number;
  percentage: number;
  difficultyCoverage: Array<{
    difficulty: 'beginner' | 'intermediate' | 'advanced';
    totalQuestions: number;
    correctAnswers: number;
  }>;
}

export interface IFoundationPlacementAssessment {
  version: string;
  percentage: number;
  correctAnswers: number;
  totalQuestions: number;
  answeredQuestions: number;
  confidence: {
    level: LearningDataConfidence;
    label: string;
    note: string;
  };
  areas: IFoundationPlacementAreaResult[];
  focusArea: IFoundationPlacementAreaResult | null;
  recommendation: {
    title: string;
    reason: string;
    href: string;
    startingLevel: 'foundation' | 'practice' | 'program_overview';
  };
  completedAt: Date;
}

export interface IStudentLearningProfile extends Document {
  userId: string;
  studentId?: string;
  profileVersion?: string;
  dataConfidence: LearningDataConfidence;
  overall: IObservedPerformance;
  programs: Map<string, IObservedPerformance>;
  subjects: Map<string, IObservedPerformance>;
  lastActivityAt?: Date;
  program: StudentProgram;
  status: 'needs_diagnostic' | 'diagnostic_completed';
  diagnosticAttemptId?: mongoose.Types.ObjectId;
  baseline: {
    overall: number;
    verbal: number;
    quantitative: number;
  };
  skillSummaries: ILearningSkillSummary[];
  placementAssessment?: IFoundationPlacementAssessment;
  focus: {
    category: 'verbal' | 'quantitative';
    skill: string;
    label: string;
  };
  recommendation: {
    title: string;
    reason: string;
    href: string;
  };
  lastDiagnosticAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const learningSkillSummarySchema = new Schema<ILearningSkillSummary>({
  key: { type: String, required: true },
  label: { type: String, required: true },
  category: { type: String, enum: ['verbal', 'quantitative'], required: true },
  totalQuestions: { type: Number, required: true, min: 0 },
  correctAnswers: { type: Number, required: true, min: 0 },
  percentage: { type: Number, required: true, min: 0, max: 100 },
}, { _id: false });

const foundationPlacementAreaResultSchema = new Schema<IFoundationPlacementAreaResult>({
  key: { type: String, required: true },
  label: { type: String, required: true },
  subjectId: { type: String, required: true },
  totalQuestions: { type: Number, required: true, min: 0 },
  correctAnswers: { type: Number, required: true, min: 0 },
  percentage: { type: Number, required: true, min: 0, max: 100 },
  difficultyCoverage: [{
    _id: false,
    difficulty: { type: String, enum: ['beginner', 'intermediate', 'advanced'], required: true },
    totalQuestions: { type: Number, required: true, min: 0 },
    correctAnswers: { type: Number, required: true, min: 0 },
  }],
}, { _id: false });

const foundationPlacementAssessmentSchema = new Schema<IFoundationPlacementAssessment>({
  version: { type: String, required: true },
  percentage: { type: Number, required: true, min: 0, max: 100 },
  correctAnswers: { type: Number, required: true, min: 0 },
  totalQuestions: { type: Number, required: true, min: 1 },
  answeredQuestions: { type: Number, required: true, min: 0 },
  confidence: {
    level: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH'], required: true },
    label: { type: String, required: true },
    note: { type: String, required: true },
  },
  areas: { type: [foundationPlacementAreaResultSchema], default: [] },
  focusArea: { type: foundationPlacementAreaResultSchema, default: null },
  recommendation: {
    title: { type: String, required: true },
    reason: { type: String, required: true },
    href: { type: String, required: true },
    startingLevel: { type: String, enum: ['foundation', 'practice', 'program_overview'], required: true },
  },
  completedAt: { type: Date, required: true },
}, { _id: false });

const observedPerformanceSchema = new Schema<IObservedPerformance>({
  attempts: { type: Number, default: 0, min: 0 },
  correctAttempts: { type: Number, default: 0, min: 0 },
  wrongAttempts: { type: Number, default: 0, min: 0 },
  accuracy: { type: Number, default: 0, min: 0, max: 100 },
  averageResponseTime: { type: Number, default: 0, min: 0 },
  responseTimeTotalSeconds: { type: Number, default: 0, min: 0 },
  lastAttemptAt: { type: Date },
  lastCorrectAt: { type: Date },
  lastWrongAt: { type: Date },
}, { _id: false });

const studentLearningProfileSchema = new Schema<IStudentLearningProfile>({
  userId: { type: String, required: true, index: true },
  studentId: { type: String },
  profileVersion: { type: String, default: 'phase-04-v1' },
  dataConfidence: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH'], default: 'LOW', index: true },
  overall: { type: observedPerformanceSchema, default: () => ({}) },
  programs: { type: Map, of: observedPerformanceSchema, default: () => new Map() },
  subjects: { type: Map, of: observedPerformanceSchema, default: () => new Map() },
  lastActivityAt: { type: Date, index: true },
  program: { type: String, enum: ['qudrat', 'tahsili'], required: true, index: true },
  status: { type: String, enum: ['needs_diagnostic', 'diagnostic_completed'], default: 'needs_diagnostic', index: true },
  diagnosticAttemptId: { type: Schema.Types.ObjectId, ref: 'DiagnosticAttempt' },
  baseline: {
    overall: { type: Number, default: 0, min: 0, max: 100 },
    verbal: { type: Number, default: 0, min: 0, max: 100 },
    quantitative: { type: Number, default: 0, min: 0, max: 100 },
  },
  skillSummaries: { type: [learningSkillSummarySchema], default: [] },
  placementAssessment: { type: foundationPlacementAssessmentSchema },
  focus: {
    category: { type: String, enum: ['verbal', 'quantitative'], default: 'verbal' },
    skill: { type: String, default: 'general' },
    label: { type: String, default: 'المهارات الأساسية' },
  },
  recommendation: {
    title: { type: String, default: 'ابدأ بالتأسيس' },
    reason: { type: String, default: 'أكمل التقييم التشخيصي لنحدد نقطة البداية.' },
    href: { type: String, default: '/foundation?program=qudrat&subject=verbal' },
  },
  lastDiagnosticAt: { type: Date },
}, { timestamps: true });

studentLearningProfileSchema.index({ userId: 1, program: 1 }, { unique: true });
studentLearningProfileSchema.index({ studentId: 1 }, { unique: true, sparse: true });

export const DiagnosticAttempt = mongoose.models['DiagnosticAttempt']
  ? mongoose.model<IDiagnosticAttempt>('DiagnosticAttempt')
  : mongoose.model<IDiagnosticAttempt>('DiagnosticAttempt', diagnosticAttemptSchema);
export const StudentLearningProfile = mongoose.models['StudentLearningProfile']
  ? mongoose.model<IStudentLearningProfile>('StudentLearningProfile')
  : mongoose.model<IStudentLearningProfile>('StudentLearningProfile', studentLearningProfileSchema);
