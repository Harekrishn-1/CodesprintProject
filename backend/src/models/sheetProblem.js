const mongoose = require('mongoose');
const { Schema } = mongoose;

const sheetProblemSchema = new Schema({
  sheetName: {
    type: String,
    required: true,
    enum: ['striver-a2z', 'striver-sde'],   // more sheets later
    default: 'striver-a2z',
  },
  order: {
    type: Number,
    required: true,          // position in the sheet, for display order
  },
  title: {
    type: String,
    required: true,
    trim: true,
  },
  topic: {
    type: String,
    required: true,          // normalized: Arrays, Graphs, DP... used for diversity
  },
  step: {
    type: String,            // original A2Z step name
  },
  category: {
    type: String,            // original sub-section name
  },

  // links
  leetcodeUrl: { type: String, default: null },
  gfgUrl:      { type: String, default: null },
  articleUrl:  { type: String, default: null },
  primaryUrl:  { type: String, required: true },
  platform: {
    type: String,
    enum: ['leetcode', 'gfg'],
    required: true,
  },

  // enrichment — filled lazily by the Gemini tagger
  pattern: {
    type: String,
    default: null,           // e.g. 'sliding-window', 'two-pointer'
  },
  difficulty: {
    type: String,
    enum: ['easy', 'medium', 'hard', null],
    default: null,
  },
  taggedAt: {
    type: Date,
    default: null,           // null means never tagged
  },
}, { timestamps: true });

sheetProblemSchema.index({ sheetName: 1, order: 1 });
sheetProblemSchema.index({ pattern: 1 });

module.exports = mongoose.model('sheetProblem', sheetProblemSchema);