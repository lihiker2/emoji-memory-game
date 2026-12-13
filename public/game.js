// לוגיקה טהורה של המשחק: בלי DOM ובלי Firebase, כדי שאפשר יהיה לבדוק אותה ב-Node.

export const STAGE_PAIRS = [3, 4, 6, 8, 10, 12];
export const LAST_STAGE = STAGE_PAIRS.length;
export const MISMATCH_DELAY_MS = 1000;
export const NICKNAME_MIN = 2;
export const NICKNAME_MAX = 12;

export const EMOJIS = ['🐶', '🐱', '🦊', '🐼', '🐸', '🦁', '🐵', '🐙', '🦄', '🐝', '🐢', '🦋'];

export function pairsForStage(stage) {
  if (!Number.isInteger(stage) || stage < 1 || stage > LAST_STAGE) {
    throw new RangeError(`שלב לא חוקי: ${stage}`);
  }
  return STAGE_PAIRS[stage - 1];
}

export function maxStageScore(stage) {
  return pairsForStage(stage) * 100;
}

// הניקוד המרבי המצטבר עד סוף השלב (כולל).
export function maxTotalScore(stage) {
  let total = 0;
  for (let s = 1; s <= stage; s++) total += maxStageScore(s);
  return total;
}

// ניקוד לשלב = max(זוגות×20, זוגות×100 − טעויות×10 − שניות×2)
export function stageScore(pairs, mistakes, seconds) {
  return Math.max(pairs * 20, pairs * 100 - mistakes * 10 - seconds * 2);
}

// שניות שלמות מאז ההתחלה. לפני שהשעון התחיל – 0.
export function elapsedSeconds(startMs, nowMs) {
  if (startMs == null) return 0;
  return Math.max(0, Math.floor((nowMs - startMs) / 1000));
}

export function shuffle(items, rng = Math.random) {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function createStage(stage, rng = Math.random) {
  const pairs = pairsForStage(stage);
  const chosen = shuffle(EMOJIS, rng).slice(0, pairs);
  const cards = shuffle([...chosen, ...chosen], rng).map((emoji) => ({
    emoji,
    open: false,
    matched: false,
  }));
  return {
    stage,
    pairs,
    cards,
    openIndexes: [], // קלפים שנפתחו במהלך הנוכחי (0–2)
    mistakes: 0,
    matchedPairs: 0,
  };
}

// הופך קלף. מחזיר:
// 'ignored'  – קלף פתוח/מותאם, אינדקס לא חוקי, או לחיצה שלישית בזמן ששני קלפים פתוחים
// 'first'    – נפתח הקלף הראשון של המהלך
// 'match'    – נמצא זוג
// 'mismatch' – זוג שונה; צריך לקרוא ל-closeMismatch אחרי כשנייה
export function flipCard(state, index) {
  const card = state.cards[index];
  if (!card || card.open || card.matched) return 'ignored';
  if (state.openIndexes.length >= 2) return 'ignored';

  card.open = true;
  state.openIndexes.push(index);
  if (state.openIndexes.length === 1) return 'first';

  const [a, b] = state.openIndexes.map((i) => state.cards[i]);
  if (a.emoji === b.emoji) {
    a.matched = b.matched = true;
    state.matchedPairs++;
    state.openIndexes = [];
    return 'match';
  }
  state.mistakes++;
  return 'mismatch';
}

export function closeMismatch(state) {
  if (state.openIndexes.length !== 2) return;
  for (const i of state.openIndexes) state.cards[i].open = false;
  state.openIndexes = [];
}

export function isStageComplete(state) {
  return state.matchedPairs === state.pairs;
}

export function normalizeNickname(raw) {
  return String(raw ?? '').trim();
}

export function isValidNickname(raw) {
  const len = [...normalizeNickname(raw)].length;
  return len >= NICKNAME_MIN && len <= NICKNAME_MAX;
}

// שומרים רק אם התוצאה גבוהה מהשיא האישי.
export function shouldSave(score, best) {
  return best == null || score > best;
}
