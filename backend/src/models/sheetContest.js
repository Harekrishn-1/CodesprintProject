const mongoose = require('mongoose');
const { Schema } = mongoose;

const sheetContestSchema = new Schema({
  userId: {
    type: Schema.Types.ObjectId,
    ref: 'user',
    required: true,
  },

  // ---- user's choices ----
  problemCount: {
    type: Number,
    required: true,
    min: 1,
    max: 20,              // asked for; may get fewer if pool is small
  },
  durationMin: {
    type: Number,
    required: true,
    min: 5,
    max: 180,
  },

  status: {
    type: String,
    enum: ['active', 'completed', 'abandoned'],
    default: 'active',
  },

  startedAt: {
    type: Date,
    default: Date.now,
  },
  expiresAt: {
    type: Date,
    required: true,       // startedAt + durationMin, computed server-side
  },
  finishedAt: {
    type: Date,
    default: null,
  },

  // ---- snapshot of the problems in this contest ----
  problems: [{
    sheetProblemId: {
      type: Schema.Types.ObjectId,
      ref: 'sheetProblem',
      required: true,
    },
    // denormalized so history renders without extra lookups
    title:      { type: String, required: true },
    topic:      { type: String },
    pattern:    { type: String, default: null },
    difficulty: { type: String, default: null },     // ← NEW
    primaryUrl: { type: String, required: true },
    platform:   { type: String, enum: ['leetcode', 'gfg'] },

    // why it was picked — useful for debugging and for the UI
    priorityScore: { type: Number },

    result: {
      type: String,
      enum: ['pending', 'solved', 'skipped'],
      default: 'pending',
    },
    markedAt: {
      type: Date,
      default: null,      // when the user tapped solved/skipped
    },
  }],

  solvedCount: {
    type: Number,
    default: 0,
  },
}, { timestamps: true });

// history page: this user's contests, newest first
sheetContestSchema.index({ userId: 1, createdAt: -1 });

// guard: only one active contest per user
sheetContestSchema.index(
  { userId: 1, status: 1 },
  { partialFilterExpression: { status: 'active' } }
);

module.exports = mongoose.model('sheetContest', sheetContestSchema);