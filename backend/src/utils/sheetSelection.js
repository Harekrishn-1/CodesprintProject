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

  // ---- 1. score nikaalo ----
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

  let note = null;
  let cooldownRelaxed = false;

  // pool bahut chhota ho gaya to cooldown dheela karo, warna contest banega hi nahi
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

  // ---- 3. group by pattern/topic ----
  const groups = new Map();
  for (const item of eligible) {
    const key = groupKey(item);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }

  // har group ke andar score se sort
  for (const list of groups.values()) {
    list.sort((a, b) => b.score - a.score);
  }

  // ---- 4. har group se best ek → candidates ----
  const candidates = [];
  for (const list of groups.values()) {
    candidates.push(list[0]);
  }
  candidates.sort((a, b) => b.score - a.score);

  const selected = candidates.slice(0, count);

  // ---- 5. fallback: groups kam pade to har group se doosri, teesri lo ----
  if (selected.length < count) {
    const alreadyPicked = new Set(selected.map((s) => String(s.problem._id)));
    const leftovers = eligible
      .filter((it) => !alreadyPicked.has(String(it.problem._id)))
      .sort((a, b) => b.score - a.score);

    for (const item of leftovers) {
      if (selected.length >= count) break;
      selected.push(item);
    }
  }

  // ---- 6. imaandaar note ----
  if (selected.length < count) {
    note = `Showing ${selected.length} of ${count} — that's all that's eligible right now.`;
  } else if (cooldownRelaxed) {
    note = 'Your revision pool is small, so some recently-revised problems were included.';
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