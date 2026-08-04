const SheetProblem = require('../models/sheetProblem');
const UserSheetProgress = require('../models/userSheetProgress');
const SheetContest = require('../models/sheetContest');
const {
  selectProblems,
  nextInterval,
  addDays,
} = require('../utils/sheetSelection');

/**
 * POST /sheet/contest/start
 * body: { problemCount, durationMin }
 */
const startSheetContest = async (req, res) => {
  try {
    const userId = req.result._id;
    const { problemCount, durationMin } = req.body;

    // ---- validate (client pe bharosa nahi) ----
    const count = Number(problemCount);
    const duration = Number(durationMin);

    if (!Number.isInteger(count) || count < 1 || count > 20) {
      return res.status(400).json({ message: 'problemCount must be between 1 and 20' });
    }
    if (!Number.isInteger(duration) || duration < 5 || duration > 180) {
      return res.status(400).json({ message: 'durationMin must be between 5 and 180' });
    }

    // ---- ek waqt me ek hi active contest ----
    const existing = await SheetContest.findOne({ userId, status: 'active' });
    if (existing) {
      if (new Date() < existing.expiresAt) {
        return res.status(409).json({
          message: 'You already have an active contest',
          contestId: existing._id,
        });
      }
      // time nikal gaya par finish nahi kiya — auto-close
      existing.status = 'abandoned';
      existing.finishedAt = new Date();
      await existing.save();
    }

    // ---- pool banao ----
    const progressList = await UserSheetProgress.find({
      userId,
      isMarked: true,
      isMastered: false,
    }).lean();

    if (!progressList.length) {
      return res.status(400).json({
        message: 'Mark some problems from the sheet before starting a contest',
      });
    }

    const problemIds = progressList.map((p) => p.sheetProblemId);
    const problems = await SheetProblem.find({ _id: { $in: problemIds } }).lean();
    const problemMap = new Map(problems.map((p) => [String(p._id), p]));

    const pool = progressList
      .map((progress) => ({
        progress,
        problem: problemMap.get(String(progress.sheetProblemId)),
      }))
      .filter((item) => item.problem); // orphan records skip

    // ---- algorithm ----
    const { selected, note } = selectProblems(pool, count, Date.now());

    if (!selected.length) {
      return res.status(400).json({ message: note });
    }

    // ---- contest banao (expiresAt server pe) ----
    const startedAt = new Date();
    const contest = await SheetContest.create({
      userId,
      problemCount: count,
      durationMin: duration,
      status: 'active',
      startedAt,
      expiresAt: new Date(startedAt.getTime() + duration * 60 * 1000),
      problems: selected.map((item) => ({
        sheetProblemId: item.problem._id,
        title: item.problem.title,
        topic: item.problem.topic,
        pattern: item.problem.pattern,
        difficulty: item.problem.difficulty,          // ← NEW
        primaryUrl: item.problem.primaryUrl,
        platform: item.problem.platform,
        priorityScore: item.score === Infinity ? 9999 : Number(item.score.toFixed(2)),
        result: 'pending',
      })),
    });

    res.status(201).json({
      message: 'Contest started',
      note,
      contest,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to start contest: ' + err.message });
  }
};

/**
 * PATCH /sheet/contest/:contestId/problem/:problemId
 * body: { result: 'solved' | 'skipped' }
 *
 * Ek problem ka result mark karta hai. Interval yahin update hota hai,
 * finish ka wait nahi karta — user beech me chhod de to bhi progress bache.
 */
const markContestProblem = async (req, res) => {
  try {
    const userId = req.result._id;
    const { contestId, problemId } = req.params;
    const { result } = req.body;

    if (!['solved', 'skipped'].includes(result)) {
      return res.status(400).json({ message: "result must be 'solved' or 'skipped'" });
    }

    const contest = await SheetContest.findOne({ _id: contestId, userId });
    if (!contest) return res.status(404).json({ message: 'Contest not found' });
    if (contest.status !== 'active') {
      return res.status(400).json({ message: 'This contest is already finished' });
    }

    const entry = contest.problems.find(
      (p) => String(p.sheetProblemId) === String(problemId)
    );
    if (!entry) {
      return res.status(404).json({ message: 'Problem not part of this contest' });
    }

    const wasSolved = entry.result === 'solved';
    entry.result = result;
    entry.markedAt = new Date();

    // solvedCount recalc (toggle karne pe bhi sahi rahega)
    if (result === 'solved' && !wasSolved) contest.solvedCount += 1;
    if (result === 'skipped' && wasSolved) contest.solvedCount -= 1;

    await contest.save();

    // ---- spaced repetition state update ----
    const progress = await UserSheetProgress.findOne({
      userId,
      sheetProblemId: problemId,
    });

    if (progress) {
      const now = new Date();
      const newInterval = nextInterval(progress.currentInterval, result);

      progress.currentInterval = newInterval;
      progress.lastRevisedAt = now;
      progress.nextDueAt = addDays(now, newInterval);
      progress.lastResult = result;
      if (result === 'solved') progress.revisionCount += 1;

      await progress.save();
    }

    res.status(200).json({
      message: `Marked as ${result}`,
      solvedCount: contest.solvedCount,
      totalProblems: contest.problems.length,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to mark: ' + err.message });
  }
};

/**
 * POST /sheet/contest/:contestId/finish
 */
const finishSheetContest = async (req, res) => {
  try {
    const userId = req.result._id;
    const { contestId } = req.params;

    const contest = await SheetContest.findOne({ _id: contestId, userId });
    if (!contest) return res.status(404).json({ message: 'Contest not found' });
    if (contest.status !== 'active') {
      return res.status(400).json({ message: 'Already finished' });
    }

    contest.status = 'completed';
    contest.finishedAt = new Date();
    await contest.save();

    const byTopic = {};
    contest.problems.forEach((p) => {
      if (!byTopic[p.topic]) byTopic[p.topic] = { solved: 0, total: 0 };
      byTopic[p.topic].total += 1;
      if (p.result === 'solved') byTopic[p.topic].solved += 1;
    });

    const timeTakenMin = Math.round(
      (contest.finishedAt - contest.startedAt) / 60000
    );

    res.status(200).json({
      message: 'Contest completed',
      result: {
        solved: contest.solvedCount,
        total: contest.problems.length,
        skipped: contest.problems.filter((p) => p.result === 'skipped').length,
        pending: contest.problems.filter((p) => p.result === 'pending').length,
        timeTakenMin,
        durationMin: contest.durationMin,
        byTopic,
      },
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to finish: ' + err.message });
  }
};

/**
 * GET /sheet/contest/active
 * Page reload pe chal raha contest wapas laane ke liye.
 */
const getActiveContest = async (req, res) => {
  try {
    const userId = req.result._id;
    const contest = await SheetContest.findOne({ userId, status: 'active' });

    if (!contest) return res.status(200).json({ contest: null });

    // time nikal gaya to auto-close
    if (new Date() >= contest.expiresAt) {
      contest.status = 'completed';
      contest.finishedAt = contest.expiresAt;
      await contest.save();
      return res.status(200).json({ contest: null, expired: true });
    }

    res.status(200).json({
      contest,
      secondsLeft: Math.max(0, Math.floor((contest.expiresAt - new Date()) / 1000)),
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed: ' + err.message });
  }
};

/**
 * GET /sheet/contest/history?limit=20
 */
const getSheetContestHistory = async (req, res) => {
  try {
    const userId = req.result._id;
    const limit = Math.min(Number(req.query.limit) || 20, 50);

    const contests = await SheetContest.find({
      userId,
      status: { $in: ['completed', 'abandoned'] },
    })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    res.status(200).json({ count: contests.length, contests });
  } catch (err) {
    res.status(500).json({ message: 'Failed: ' + err.message });
  }
};

module.exports = {
  startSheetContest,
  markContestProblem,
  finishSheetContest,
  getActiveContest,
  getSheetContestHistory,
};