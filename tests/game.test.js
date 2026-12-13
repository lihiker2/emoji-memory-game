import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  STAGE_PAIRS, LAST_STAGE, EMOJIS,
  pairsForStage, maxStageScore, maxTotalScore, stageScore, elapsedSeconds,
  createStage, flipCard, closeMismatch, isStageComplete,
  isValidNickname, shouldSave,
} from '../public/game.js';

// מחולל אקראי קבוע כדי שהבדיקות יחזרו על עצמן.
function seeded(seed = 1) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

// מוצא את שני האינדקסים של אותו אימוג'י ואינדקס של אימוג'י אחר.
function findPair(state, emoji) {
  return state.cards.flatMap((c, i) => (c.emoji === emoji ? [i] : []));
}

test('מספר הזוגות בכל שלב לפי הטבלה', () => {
  assert.deepEqual(STAGE_PAIRS, [3, 4, 6, 8, 10, 12]);
  assert.equal(LAST_STAGE, 6);
  [3, 4, 6, 8, 10, 12].forEach((pairs, i) => assert.equal(pairsForStage(i + 1), pairs));
  assert.throws(() => pairsForStage(0), RangeError);
  assert.throws(() => pairsForStage(7), RangeError);
});

test('בכל שלב יש פי 2 קלפים, וכל אימוג\'י מופיע בדיוק פעמיים', () => {
  assert.ok(EMOJIS.length >= 12);
  for (let stage = 1; stage <= 6; stage++) {
    const s = createStage(stage, seeded(stage));
    assert.equal(s.cards.length, pairsForStage(stage) * 2);
    const counts = {};
    s.cards.forEach((c) => (counts[c.emoji] = (counts[c.emoji] || 0) + 1));
    assert.equal(Object.keys(counts).length, pairsForStage(stage));
    Object.values(counts).forEach((n) => assert.equal(n, 2));
    assert.ok(s.cards.every((c) => !c.open && !c.matched));
  }
});

test('ניקוד מרבי בשלב ומצטבר', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(maxStageScore), [300, 400, 600, 800, 1000, 1200]);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(maxTotalScore), [300, 700, 1300, 2100, 3100, 4300]);
});

test('נוסחת הניקוד', () => {
  assert.equal(stageScore(3, 0, 0), 300);
  assert.equal(stageScore(3, 2, 10), 300 - 20 - 20);
  assert.equal(stageScore(12, 5, 40), 1200 - 50 - 80);
});

test('רצפת הניקוד: לא פחות מזוגות×20', () => {
  assert.equal(stageScore(3, 100, 1000), 60);
  assert.equal(stageScore(12, 50, 500), 240);
  assert.equal(stageScore(3, 0, 120), 60); // 300-240=60 בדיוק על הרצפה
  assert.equal(stageScore(3, 0, 119), 62);
});

test('שניות שלמות בלבד, 0 לפני שהשעון התחיל', () => {
  assert.equal(elapsedSeconds(null, 5000), 0);
  assert.equal(elapsedSeconds(1000, 1999), 0);
  assert.equal(elapsedSeconds(1000, 2000), 1);
  assert.equal(elapsedSeconds(1000, 13999), 12);
});

test('זוג זהה נשאר פתוח', () => {
  const s = createStage(1, seeded(3));
  const [a, b] = findPair(s, s.cards[0].emoji);
  assert.equal(flipCard(s, a), 'first');
  assert.equal(flipCard(s, b), 'match');
  assert.ok(s.cards[a].matched && s.cards[b].matched);
  assert.equal(s.matchedPairs, 1);
  assert.equal(s.mistakes, 0);
});

test('זוג שונה נספר כטעות ונסגר אחרי closeMismatch', () => {
  const s = createStage(1, seeded(4));
  const a = 0;
  const b = s.cards.findIndex((c) => c.emoji !== s.cards[0].emoji);
  flipCard(s, a);
  assert.equal(flipCard(s, b), 'mismatch');
  assert.equal(s.mistakes, 1);
  assert.ok(s.cards[a].open && s.cards[b].open);
  closeMismatch(s);
  assert.ok(!s.cards[a].open && !s.cards[b].open);
  assert.deepEqual(s.openIndexes, []);
});

test('התעלמות מלחיצה על קלף פתוח', () => {
  const s = createStage(2, seeded(5));
  flipCard(s, 0);
  assert.equal(flipCard(s, 0), 'ignored');
  assert.deepEqual(s.openIndexes, [0]);
  assert.equal(s.mistakes, 0);
});

test('התעלמות מלחיצה על קלף שכבר הותאם', () => {
  const s = createStage(1, seeded(6));
  const [a, b] = findPair(s, s.cards[0].emoji);
  flipCard(s, a);
  flipCard(s, b);
  assert.equal(flipCard(s, a), 'ignored');
  assert.deepEqual(s.openIndexes, []);
});

test('התעלמות מלחיצה שלישית בזמן ששני קלפים פתוחים', () => {
  const s = createStage(2, seeded(7));
  const a = 0;
  const b = s.cards.findIndex((c) => c.emoji !== s.cards[0].emoji);
  const c = s.cards.findIndex((card, i) => i !== a && i !== b);
  flipCard(s, a);
  flipCard(s, b);
  assert.equal(flipCard(s, c), 'ignored');
  assert.equal(s.cards[c].open, false);
  assert.equal(s.mistakes, 1);
});

test('התעלמות מאינדקס לא חוקי', () => {
  const s = createStage(1, seeded(8));
  assert.equal(flipCard(s, -1), 'ignored');
  assert.equal(flipCard(s, 99), 'ignored');
});

test('השלב מושלם כשכל הזוגות נמצאו', () => {
  const s = createStage(3, seeded(9));
  const emojis = [...new Set(s.cards.map((c) => c.emoji))];
  emojis.forEach((e, i) => {
    assert.equal(isStageComplete(s), false);
    const [a, b] = findPair(s, e);
    flipCard(s, a);
    flipCard(s, b);
    assert.equal(s.matchedPairs, i + 1);
  });
  assert.equal(isStageComplete(s), true);
});

test('בדיקת כינוי: 2–12 תווים אחרי חיתוך רווחים', () => {
  assert.equal(isValidNickname('א'), false);
  assert.equal(isValidNickname('  א  '), false);
  assert.equal(isValidNickname('אב'), true);
  assert.equal(isValidNickname('אבגדהוזחטיכל'), true); // 12
  assert.equal(isValidNickname('אבגדהוזחטיכלמ'), false); // 13
  assert.equal(isValidNickname(''), false);
  assert.equal(isValidNickname(undefined), false);
});

test('שומרים רק תוצאה גבוהה מהשיא', () => {
  assert.equal(shouldSave(100, null), true);
  assert.equal(shouldSave(100, 50), true);
  assert.equal(shouldSave(50, 100), false);
  assert.equal(shouldSave(100, 100), false);
});
