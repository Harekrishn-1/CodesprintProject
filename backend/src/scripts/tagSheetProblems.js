require('dotenv').config();
const mongoose = require('mongoose');
const { GoogleGenAI } = require('@google/genai');
const SheetProblem = require('../models/sheetProblem');
const UserSheetProgress = require('../models/userSheetProgress');

// ---------------------------------------------------------------
// Fixed pattern vocabulary.
// Gemini ko isi list me se chunna hai — free-text nahi.
// Warna "sliding window", "Sliding Window", "window-sliding" jaise
// teen alag tag ban jayenge aur grouping toot jayegi.
// ---------------------------------------------------------------
const PATTERNS = [
  'two-pointer', 'sliding-window', 'prefix-sum', 'hashing', 'sorting',
  'binary-search', 'binary-search-on-answer', 'greedy', 'stack',
  'monotonic-stack', 'queue', 'heap', 'linked-list-traversal',
  'fast-slow-pointer', 'recursion', 'backtracking', 'divide-and-conquer',
  'bit-manipulation', 'math', 'matrix', 'string-manipulation',
  'tree-traversal', 'tree-construction', 'bst', 'lowest-common-ancestor',
  'trie', 'graph-traversal', 'topological-sort', 'shortest-path',
  'disjoint-set', 'minimum-spanning-tree', 'dp-1d', 'dp-2d-grid',
  'dp-subsequence', 'dp-knapsack', 'dp-string', 'dp-stocks', 'dp-lis',
  'dp-partition', 'simulation',
];

const BATCH_SIZE = 20;
const DELAY_MS = 1500;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function buildPrompt(batch) {
  const list = batch
    .map((p, i) => `${i + 1}. "${p.title}" (topic: ${p.topic}, section: ${p.category})`)
    .join('\n');

  return `You are labelling DSA practice problems from Striver's A2Z sheet.

For each problem below, identify:
1. Its core algorithmic pattern — pick EXACTLY ONE from this list:
${PATTERNS.join(', ')}

2. Its difficulty — one of: easy, medium, hard

Rules:
- Use only the pattern labels given above. Do not invent new ones.
- If a problem could fit several, pick the one a person would most likely
  recognise it by when revising.
- Respond with ONLY a JSON array, no markdown fences, no explanation.

Format:
[{"n": 1, "pattern": "two-pointer", "difficulty": "easy"}, ...]

Problems:
${list}`;
}

function parseResponse(text, batchSize) {
  const cleaned = text.replace(/```json/gi, '').replace(/```/g, '').trim();

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\[[\s\S]*\]/);
    if (!match) throw new Error('No JSON array in response');
    parsed = JSON.parse(match[0]);
  }

  if (!Array.isArray(parsed)) throw new Error('Response is not an array');

  return parsed.filter((item) => {
    if (!item || typeof item.n !== 'number') return false;
    if (item.n < 1 || item.n > batchSize) return false;
    if (!PATTERNS.includes(item.pattern)) {
      console.warn(`  skipped invalid pattern: "${item.pattern}"`);
      return false;
    }
    if (!['easy', 'medium', 'hard'].includes(item.difficulty)) return false;
    return true;
  });
}

async function tagBatch(ai, batch) {
  const response = await ai.models.generateContent({
    model: 'gemini-flash-latest',
    contents: buildPrompt(batch),
  });

  const text = response.text;
  if (!text) throw new Error('Empty response from Gemini');

  const items = parseResponse(text, batch.length);

  const ops = items.map((item) => {
    const problem = batch[item.n - 1];
    return {
      updateOne: {
        filter: { _id: problem._id },
        update: {
          $set: {
            pattern: item.pattern,
            difficulty: item.difficulty,
            taggedAt: new Date(),
          },
        },
      },
    };
  });

  if (ops.length) await SheetProblem.bulkWrite(ops, { ordered: false });
  return ops.length;
}

async function main() {
  const onlyMarked = process.argv.includes('--marked-only');
  const limitArg = process.argv.find((a) => a.startsWith('--limit='));
  const limit = limitArg ? Number(limitArg.split('=')[1]) : null;

  if (!process.env.GEMINI_KEY) {
    console.error('GEMINI_KEY missing in .env');
    process.exit(1);
  }

  await mongoose.connect(process.env.DB_CONNECT_STRING);
  console.log('Connected to MongoDB');

  const filter = { sheetName: 'striver-a2z', taggedAt: null };

  if (onlyMarked) {
    const markedIds = await UserSheetProgress.distinct('sheetProblemId', {
      isMarked: true,
    });
    filter._id = { $in: markedIds };
    console.log(`Lazy mode: ${markedIds.length} problems are marked by users`);
  }

  let query = SheetProblem.find(filter).sort({ order: 1 });
  if (limit) query = query.limit(limit);

  const untagged = await query.lean();
  console.log(`${untagged.length} problems need tagging`);

  if (!untagged.length) {
    await mongoose.disconnect();
    console.log('Nothing to do.');
    return;
  }

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_KEY });

  let tagged = 0;
  let failed = 0;

  for (let i = 0; i < untagged.length; i += BATCH_SIZE) {
    const batch = untagged.slice(i, i + BATCH_SIZE);
    const batchNo = Math.floor(i / BATCH_SIZE) + 1;
    const totalBatches = Math.ceil(untagged.length / BATCH_SIZE);

    process.stdout.write(`Batch ${batchNo}/${totalBatches} (${batch.length}) ... `);

    try {
      const n = await tagBatch(ai, batch);
      tagged += n;
      console.log(`tagged ${n}`);
    } catch (err) {
      failed += batch.length;
      console.log(`FAILED — ${err.message}`);
    }

    if (i + BATCH_SIZE < untagged.length) await sleep(DELAY_MS);
  }

  console.log('---');
  console.log('Tagged :', tagged);
  console.log('Failed :', failed);

  const dist = await SheetProblem.aggregate([
    { $match: { sheetName: 'striver-a2z', pattern: { $ne: null } } },
    { $group: { _id: '$pattern', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
  ]);

  console.log('---');
  console.log('Pattern distribution:');
  dist.forEach((d) => console.log(String(d.count).padStart(4), d._id));

  const remaining = await SheetProblem.countDocuments({
    sheetName: 'striver-a2z',
    taggedAt: null,
  });
  console.log('---');
  console.log('Still untagged:', remaining);

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('Tagger failed:', err);
  process.exit(1);
});