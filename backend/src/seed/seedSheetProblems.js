require('dotenv').config();
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const SheetProblem = require('../models/sheetProblem');

// GFG links me ganda query string hota hai — saaf kar do
function cleanUrl(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    // practice.geeksforgeeks.org ab geeksforgeeks.org pe redirect hota hai
    return u.origin + u.pathname;
  } catch {
    return url; // malformed URL — jaisa hai waisa rakh do
  }
}

async function seed() {
  const uri = process.env.DB_CONNECT_STRING;
  if (!uri) {
    console.error('DB_CONNECT_STRING missing in .env');
    process.exit(1);
  }

  await mongoose.connect(uri);
  console.log('Connected to MongoDB');

  const filePath = path.join(__dirname, 'striver-a2z-problems.json');
  const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  console.log(`Read ${raw.length} problems from JSON`);

  const ops = raw.map((p) => {
    const leetcodeUrl = cleanUrl(p.leetcodeUrl);
    const gfgUrl = cleanUrl(p.gfgUrl);

    return {
      updateOne: {
        filter: { sheetName: p.sheetName, order: p.order },
        update: {
          $set: {
            sheetName: p.sheetName,
            order: p.order,
            title: p.title,
            topic: p.topic,
            step: p.step,
            category: p.category,
            leetcodeUrl,
            gfgUrl,
            articleUrl: p.articleUrl,
            primaryUrl: leetcodeUrl || gfgUrl,
            platform: leetcodeUrl ? 'leetcode' : 'gfg',
          },
          // pattern/difficulty/taggedAt ko haath mat lagao —
          // dobara seed karne pe Gemini ka kiya hua kaam mit jayega
          $setOnInsert: {
            pattern: null,
            difficulty: null,
            taggedAt: null,
          },
        },
        upsert: true,
      },
    };
  });

  const result = await SheetProblem.bulkWrite(ops, { ordered: false });
  console.log('---');
  console.log('Inserted :', result.upsertedCount);
  console.log('Updated  :', result.modifiedCount);
  console.log('Matched  :', result.matchedCount);

  const total = await SheetProblem.countDocuments({ sheetName: 'striver-a2z' });
  console.log('Total in DB:', total);

  // sanity check
  const noUrl = await SheetProblem.countDocuments({
    sheetName: 'striver-a2z',
    primaryUrl: { $in: [null, ''] },
  });
  if (noUrl > 0) console.warn(`WARNING: ${noUrl} problems have no primaryUrl`);

  const topics = await SheetProblem.distinct('topic', { sheetName: 'striver-a2z' });
  console.log('Topics:', topics.length, '→', topics.join(', '));

  await mongoose.disconnect();
  console.log('Done.');
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});