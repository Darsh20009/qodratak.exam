import mongoose, { Schema } from "mongoose";

export interface IDoctorPortalProgress {
  userId: string;
  completedLessonIds: string[];
  quizResults: Map<
    string,
    { score: number; total: number; attemptedAt: Date }
  >;
  quizHistory: Array<{
    attemptId: string;
    lessonId: string;
    score: number;
    total: number;
    attemptedAt: Date;
  }>;
}

const quizSummarySchema = new Schema(
  {
    score: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 1 },
    attemptedAt: { type: Date, required: true },
  },
  { _id: false },
);

const quizHistoryEntrySchema = new Schema(
  {
    attemptId: { type: String, required: true },
    lessonId: { type: String, required: true },
    score: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 1 },
    attemptedAt: { type: Date, required: true },
  },
  { _id: false },
);

const doctorPortalProgressSchema = new Schema<IDoctorPortalProgress>(
  {
    userId: { type: String, required: true, unique: true, index: true },
    completedLessonIds: { type: [String], default: [] },
    quizResults: {
      type: Map,
      of: quizSummarySchema,
      default: {},
    },
    quizHistory: { type: [quizHistoryEntrySchema], default: [] },
  },
  { timestamps: true },
);

export const DoctorPortalProgress =
  mongoose.models.DoctorPortalProgress ||
  mongoose.model<IDoctorPortalProgress>(
    "DoctorPortalProgress",
    doctorPortalProgressSchema,
  );
