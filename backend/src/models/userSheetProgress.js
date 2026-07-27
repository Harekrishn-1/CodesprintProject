const mongoose = require('mongoose');
const { Schema } = mongoose;

const userSheetProgressSchema = new Schema({
  userId: {
    type: Schema.Types.ObjectId,
    ref: 'user',
    required: true,
  },
  sheetProblemId: {
    type: Schema.Types.ObjectId,
    ref: 'sheetProblem',
    required: true,
  },

  // user actions
  isMarked: {
    type: Boolean,
    default: false,          // marked for revision — only these enter contests
  },
  markedAt: {
    type: Date,
    default: null,
  },
  isMastered: {
    type: Boolean,
    default: false,          // user says "I know this cold" — removed from pool
  },

  // spaced repetition state
  revisionCount: {
    type: Number,
    default: 0,
  },
  lastRevisedAt: {
    type: Date,
    default: null,           // null = never revised, gets top priority
  },
  currentInterval: {
    type: Number,
    default: 1,              // days
  },
  nextDueAt: {
    type: Date,
    default: null,           // display only; selection uses the priority score
  },

  lastResult: {
    type: String,
    enum: ['solved', 'skipped', null],
    default: null,
  },
}, { timestamps: true });

// one record per user per problem
userSheetProgressSchema.index(
  { userId: 1, sheetProblemId: 1 },
  { unique: true }
);

// the query that builds a contest
userSheetProgressSchema.index({ userId: 1, isMarked: 1, isMastered: 1 });

module.exports = mongoose.model('userSheetProgress', userSheetProgressSchema);