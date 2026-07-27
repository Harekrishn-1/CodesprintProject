const SheetProblem = require('../models/sheetProblem');
const UserSheetProgress = require('../models/userSheetProgress');

/**
 * GET /sheet/problems
 * Poori sheet, user ke progress ke saath merged.
 * Optional query: ?topic=Graphs  &marked=true
 */
const getSheetProblems = async (req, res) => {
  try {
    const userId = req.result._id;
    const { topic, marked } = req.query;

    const filter = { sheetName: 'striver-a2z' };
    if (topic) filter.topic = topic;

    const problems = await SheetProblem.find(filter)
      .sort({ order: 1 })
      .lean();

    // is user ke saare progress records ek query me
    const progressList = await UserSheetProgress.find({ userId }).lean();

    // O(1) lookup ke liye map bana lo
    const progressMap = new Map(
      progressList.map((p) => [String(p.sheetProblemId), p])
    );

    let merged = problems.map((p) => {
      const prog = progressMap.get(String(p._id));
      return {
        _id: p._id,
        title: p.title,
        topic: p.topic,
        step: p.step,
        category: p.category,
        order: p.order,                    
        leetcodeUrl: p.leetcodeUrl,        
        gfgUrl: p.gfgUrl,                  
        articleUrl: p.articleUrl,
        primaryUrl: p.primaryUrl,
        platform: p.platform,
        pattern: p.pattern,
        difficulty: p.difficulty,
        isMarked: prog?.isMarked || false,
        isMastered: prog?.isMastered || false,
        revisionCount: prog?.revisionCount || 0,
        lastRevisedAt: prog?.lastRevisedAt || null,
      };
    });

    if (marked === 'true') {
      merged = merged.filter((p) => p.isMarked && !p.isMastered);
    }

    res.status(200).json({
      total: merged.length,
      problems: merged,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to load sheet: ' + err.message });
  }
};

/**
 * POST /sheet/mark/:problemId
 * Toggle karta hai — marked hai to hata do, nahi hai to laga do.
 */
const toggleMark = async (req, res) => {
  try {
    const userId = req.result._id;
    const { problemId } = req.params;

    const problem = await SheetProblem.findById(problemId).lean();
    if (!problem) {
      return res.status(404).json({ message: 'Problem not found' });
    }

    let progress = await UserSheetProgress.findOne({
      userId,
      sheetProblemId: problemId,
    });

    if (!progress) {
      // pehli baar mark ho rahi hai
      progress = await UserSheetProgress.create({
        userId,
        sheetProblemId: problemId,
        isMarked: true,
        markedAt: new Date(),
        currentInterval: 1,
        // lastRevisedAt null hi rehne do — isse top priority milegi
      });

      return res.status(201).json({
        message: 'Marked for revision',
        isMarked: true,
        needsTagging: !problem.pattern,   // frontend/tagger ke liye hint
      });
    }

    // toggle
    progress.isMarked = !progress.isMarked;
    progress.markedAt = progress.isMarked ? new Date() : null;
    await progress.save();

    res.status(200).json({
      message: progress.isMarked ? 'Marked for revision' : 'Removed from revision',
      isMarked: progress.isMarked,
      needsTagging: progress.isMarked && !problem.pattern,
    });
  } catch (err) {
    // unique index race condition — double click se do request aa gayi
    if (err.code === 11000) {
      return res.status(409).json({ message: 'Already processing, try again' });
    }
    res.status(500).json({ message: 'Failed to toggle mark: ' + err.message });
  }
};

/**
 * POST /sheet/mastered/:problemId
 * "Mujhe ye achhe se aati hai" — pool se hata do par record rakho.
 */
const toggleMastered = async (req, res) => {
  try {
    const userId = req.result._id;
    const { problemId } = req.params;

    const progress = await UserSheetProgress.findOne({
      userId,
      sheetProblemId: problemId,
    });

    if (!progress) {
      return res.status(404).json({ message: 'Mark it for revision first' });
    }

    progress.isMastered = !progress.isMastered;
    await progress.save();

    res.status(200).json({
      message: progress.isMastered
        ? 'Marked as mastered — it will not appear in contests'
        : 'Back in the revision pool',
      isMastered: progress.isMastered,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed: ' + err.message });
  }
};

/**
 * GET /sheet/stats
 * Dashboard ke liye — kitni marked, kitni due, cycle kitne din ka.
 */
const getSheetStats = async (req, res) => {
  try {
    const userId = req.result._id;

    // sheet ki sab problems (difficulty ke saath)
    const allProblems = await SheetProblem.find(
      { sheetName: 'striver-a2z' },
      { difficulty: 1 }
    ).lean();

    const problemDiff = new Map(
      allProblems.map((p) => [String(p._id), p.difficulty || 'unknown'])
    );

    const progressList = await UserSheetProgress.find({
      userId,
      isMarked: true,
      isMastered: false,
    }).lean();

    // ---- difficulty ke hisaab se ginti ----
    const byDifficulty = {
      easy:    { total: 0, marked: 0, revised: 0 },
      medium:  { total: 0, marked: 0, revised: 0 },
      hard:    { total: 0, marked: 0, revised: 0 },
    };

    allProblems.forEach((p) => {
      const d = p.difficulty;
      if (byDifficulty[d]) byDifficulty[d].total += 1;
    });

    progressList.forEach((prog) => {
      const d = problemDiff.get(String(prog.sheetProblemId));
      if (!byDifficulty[d]) return;
      byDifficulty[d].marked += 1;
      if (prog.revisionCount > 0) byDifficulty[d].revised += 1;
    });

    const totalMarked = progressList.length;
    const neverRevised = progressList.filter((p) => !p.lastRevisedAt).length;
    const totalRevised = progressList.filter((p) => p.revisionCount > 0).length;

    res.status(200).json({
      totalInSheet: allProblems.length,
      totalMarked,
      neverRevised,
      totalRevised,
      byDifficulty,
      estimatedCycleDays: totalMarked > 0 ? Math.ceil(totalMarked / 5) : 0,
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed: ' + err.message });
  }
};

module.exports = {
  getSheetProblems,
  toggleMark,
  toggleMastered,
  getSheetStats,
};