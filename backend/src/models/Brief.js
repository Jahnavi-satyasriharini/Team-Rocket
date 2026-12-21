import mongoose from 'mongoose';

const confirmedRequirementSubSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    details: { type: String, default: '', trim: true },
    category: { type: String, default: '', trim: true },
    evidence: { type: String, required: true },
  },
  { _id: false }
);

const unclearRequirementSubSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    details: { type: String, default: '', trim: true },
    category: { type: String, default: '', trim: true },
    evidence: { type: String, required: true },
    reason: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const missingRequirementSubSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    details: { type: String, default: '', trim: true },
    category: { type: String, default: '', trim: true },
    reason: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const clarificationQuestionSubSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true },
    question: { type: String, required: true, trim: true },
    context: { type: String, default: '', trim: true },
    priority: {
      type: String,
      enum: ['High', 'Medium', 'Low'],
      required: true,
    },
    relatedRequirementId: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const deliverableSubSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    phase: { type: String, default: '', trim: true },
    completed: { type: Boolean, default: false },
  },
  { _id: false }
);

const briefSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      default: null,
      trim: true,
      maxlength: 120,
    },
    originalRequest: {
      type: String,
      required: true,
      immutable: true,
      maxlength: 20000,
    },
    summary: {
      type: String,
      default: '',
      trim: true,
      maxlength: 5000,
    },
    confirmed: {
      type: [confirmedRequirementSubSchema],
      default: [],
    },
    unclear: {
      type: [unclearRequirementSubSchema],
      default: [],
    },
    missing: {
      type: [missingRequirementSubSchema],
      default: [],
    },
    clarificationQuestions: {
      type: [clarificationQuestionSubSchema],
      default: [],
    },
    deliverables: {
      type: [deliverableSubSchema],
      default: [],
    },
    finalBrief: {
      type: String,
      default: '',
      maxlength: 50000,
    },
    idempotencyKey: {
      type: String,
      default: undefined,
      trim: true,
      maxlength: 128,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        ret.id = String(ret._id);
        delete ret.idempotencyKey;
        return ret;
      },
    },
  }
);

// Indexes for newest-first listing, updates, title search, and idempotent creation.
briefSchema.index({ createdAt: -1 });
briefSchema.index({ updatedAt: -1 });
briefSchema.index({ title: 1 });
briefSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });

export const Brief = mongoose.models.Brief || mongoose.model('Brief', briefSchema);
