/**
 * Striver Sheet Revision — problem selection.
 *
 * Pure functions. Koi DB call nahi, koi Date.now() side effect nahi
 * (time bahar se aata hai) — isliye test karna aasan hai.
 */

const COOLDOWN_DAYS = 2;        // itne din me revise ki hui problem dobara nahi
const RELAXED_COOLDOWN_DAYS = 1; // pool chhota pade to yahan tak dheela karo

// spaced repetition ladder (days) — placement season ke hisaab se 45 pe cap
const INTERVAL_LADDER = [1, 3, 7, 14, 30, 45];

/**
 * Priority score = kitna neglected hai.
 * Zyada score = zyada urgent.
 *
 * lastRevisedAt null ho (kabhi revise nahi ki) → Infinity, sabse upar.
 */
function computeScore(progress, now) {
  if (!progress.lastRevisedAt) return Infinity;

  const msPerDay = 1000 * 60 * 60 * 24;
  const daysSince = (now - new Date(progress.lastRevisedAt).getTime()) / msPerDay;
  const interval = progress.currentInterval || 1;

  return daysSince / interval;
}

function daysSince(date, now) {
  if (!date) return null;
  return (now - new Date(date).getTime()) / (1000 * 60 * 60 * 24);
}

/**
 * Grouping key — pattern preferred, warna topic.
 *
 * Pattern zyada barik diversity deta hai (sliding-window vs two-pointer,
 * dono "Arrays" hote hue bhi alag). Jab tak Gemini ne tag nahi kiya,
 * topic se kaam chala lete hain.
 */
function groupKey(item) {
  return item.problem.pattern || item.problem.topic || 'uncategorized';
}

const DIFFICULTY_RATIO = { easy: 0.4, medium: 0.4, hard: 0.2 };

/**
 * Largest-remainder method — N problems ko easy/medium/hard me baanto.
 * 5 → 2 easy, 2 medium, 1 hard
 * 4 → 2 easy, 1 medium, 1 hard
 * 3 → 1 easy, 1 medium, 1 hard
 */
function computeQuota(count) {
  const exact = {
    easy: count * DIFFICULTY_RATIO.easy,
    medium: count * DIFFICULTY_RATIO.medium,
    hard: count * DIFFICULTY_RATIO.hard,
  };

  const quota = {
    easy: Math.floor(exact.easy),
    medium: Math.floor(exact.medium),
    hard: Math.floor(exact.hard),
  };

  let remaining = count - (quota.easy + quota.medium + quota.hard);

  // bache hue slots sabse badi fraction wale ko
  const fractions = Object.keys(exact)
    .map((k) => ({ key: k, frac: exact[k] - Math.floor(exact[k]) }))
    .sort((a, b) => b.frac - a.frac);

  let i = 0;
  while (remaining > 0) {
    quota[fractions[i % fractions.length].key] += 1;
    remaining -= 1;
    i += 1;
  }

  return quota;
}

/**
 * Ek bucket se n problems chuno — topic diversity pehle, pattern doosre number pe.
 */
function pickFromBucket(bucket, n, usedTopics, usedPatterns) {
  const picked = [];
  const sorted = [...bucket].sort((a, b) => b.score - a.score);
  const taken = new Set();

  // Pass 1: naya topic
  for (const item of sorted) {
    if (picked.length >= n) break;
    const topic = item.problem.topic;
    if (usedTopics.has(topic)) continue;
    picked.push(item);
    taken.add(String(item.problem._id));
    usedTopics.add(topic);
    if (item.problem.pattern) usedPatterns.add(item.problem.pattern);
  }

  // Pass 2: topic repeat chalega, par pattern naya ho
  for (const item of sorted) {
    if (picked.length >= n) break;
    if (taken.has(String(item.problem._id))) continue;
    const pattern = item.problem.pattern;
    if (pattern && usedPatterns.has(pattern)) continue;
    picked.push(item);
    taken.add(String(item.problem._id));
    if (pattern) usedPatterns.add(pattern);
  }

  // Pass 3: jo bacha, score order me
  for (const item of sorted) {
    if (picked.length >= n) break;
    if (taken.has(String(item.problem._id))) continue;
    picked.push(item);
    taken.add(String(item.problem._id));
  }

  return picked;
}

/**
 * Main selection.
 *
 * @param {Array} pool  - [{ progress, problem }]  marked + not mastered
 * @param {Number} count - user ne kitni maangi
 * @param {Number} now   - Date.now()
 * @returns { selected, note }
 */
function selectProblems(pool, count, now) {
  if (!pool.length) {
    return { selected: [], note: 'No problems marked for revision yet.' };
  }

  // ---- 1. score ----
  const scored = pool.map((item) => ({
    ...item,
    score: computeScore(item.progress, now),
    daysSinceRevision: daysSince(item.progress.lastRevisedAt, now),
  }));

  // ---- 2. cooldown ----
  let eligible = scored.filter((it) => {
    const d = it.daysSinceRevision;
    return d === null || d >= COOLDOWN_DAYS;
  });

  let cooldownRelaxed = false;
  if (eligible.length < count) {
    const relaxed = scored.filter((it) => {
      const d = it.daysSinceRevision;
      return d === null || d >= RELAXED_COOLDOWN_DAYS;
    });
    if (relaxed.length > eligible.length) {
      eligible = relaxed;
      cooldownRelaxed = true;
    }
  }

  if (!eligible.length) {
    return {
      selected: [],
      note: 'All your marked problems were revised very recently. Come back tomorrow.',
    };
  }

  // ---- 3. difficulty buckets ----
  const buckets = { easy: [], medium: [], hard: [], unknown: [] };
  eligible.forEach((it) => {
    const d = it.problem.difficulty;
    if (buckets[d]) buckets[d].push(it);
    else buckets.unknown.push(it);
  });

  const quota = computeQuota(count);

  // ---- 4. hard pehle (sabse kam available hoti hai), phir medium, phir easy ----
  const usedTopics = new Set();
  const usedPatterns = new Set();
  const selected = [];
  let shortfall = 0;

  for (const level of ['hard', 'medium', 'easy']) {
    const want = quota[level];
    if (want <= 0) continue;
    const got = pickFromBucket(buckets[level], want, usedTopics, usedPatterns);
    selected.push(...got);
    shortfall += want - got.length;
  }

  // ---- 5. shortfall bharo — kisi bhi difficulty se ----
  if (shortfall > 0) {
    const pickedIds = new Set(selected.map((s) => String(s.problem._id)));
    const leftovers = eligible.filter((it) => !pickedIds.has(String(it.problem._id)));
    const extra = pickFromBucket(leftovers, shortfall, usedTopics, usedPatterns);
    selected.push(...extra);
  }

  // ---- 6. note ----
  let note = null;
  if (selected.length < count) {
    note = `Showing ${selected.length} of ${count} — that's all that's eligible right now.`;
  } else if (cooldownRelaxed) {
    note = 'Your revision pool is small, so some recently-revised problems were included.';
  } else {
    const counts = { easy: 0, medium: 0, hard: 0 };
    selected.forEach((s) => {
      if (counts[s.problem.difficulty] !== undefined) counts[s.problem.difficulty] += 1;
    });
    note = `${counts.easy} easy · ${counts.medium} medium · ${counts.hard} hard`;
  }

  return { selected, note };
}

/**
 * Solve/skip ke baad naya interval.
 *
 * Solved  → ladder me ek seedhi upar
 * Skipped → wapas shuruaat pe (jaldi dobara aayegi)
 */
function nextInterval(currentInterval, result) {
  if (result === 'skipped') return INTERVAL_LADDER[0];

  const idx = INTERVAL_LADDER.indexOf(currentInterval);
  if (idx === -1) return INTERVAL_LADDER[0];          // koi purana/galat value
  if (idx === INTERVAL_LADDER.length - 1) return currentInterval; // top pe hai
  return INTERVAL_LADDER[idx + 1];
}

function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

module.exports = {
  selectProblems,
  computeScore,
  nextInterval,
  addDays,
  INTERVAL_LADDER,
  COOLDOWN_DAYS,
};