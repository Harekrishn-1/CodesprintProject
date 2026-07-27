const express = require('express');
const sheetRouter = express.Router();
const userMiddleware = require('../middleware/userMiddleware');
const {
  getSheetProblems,
  toggleMark,
  toggleMastered,
  getSheetStats,
} = require('../controllers/sheetRevision');

const {
  startSheetContest,
  markContestProblem,
  finishSheetContest,
  getActiveContest,
  getSheetContestHistory,
} = require('../controllers/sheetContest');

sheetRouter.get('/problems', userMiddleware, getSheetProblems);
sheetRouter.get('/stats', userMiddleware, getSheetStats);
sheetRouter.post('/mark/:problemId', userMiddleware, toggleMark);
sheetRouter.post('/mastered/:problemId', userMiddleware, toggleMastered);

sheetRouter.post('/contest/start', userMiddleware, startSheetContest);
sheetRouter.get('/contest/active', userMiddleware, getActiveContest);
sheetRouter.get('/contest/history', userMiddleware, getSheetContestHistory);
sheetRouter.patch('/contest/:contestId/problem/:problemId', userMiddleware, markContestProblem);
sheetRouter.post('/contest/:contestId/finish', userMiddleware, finishSheetContest);

module.exports = sheetRouter;