// מסכים ואירועים. הלוגיקה עצמה נמצאת ב-game.js, והתקשורת עם השרת ב-firebase.js.
import {
  LAST_STAGE, MISMATCH_DELAY_MS,
  createStage, flipCard, closeMismatch, isStageComplete,
  stageScore, elapsedSeconds, normalizeNickname, isValidNickname, shouldSave,
} from './game.js';

const NETWORK_TIMEOUT_MS = 15000; // ברשת סלולרית החיבור הראשון ל-Firebase יכול להיות איטי
const NOT_SAVED_MSG = 'התוצאה לא נשמרה (אין חיבור לשרת).';
const BOARD_COLS = { 6: 3, 8: 4, 12: 4, 16: 4, 20: 5, 24: 6 };

const $ = (id) => document.getElementById(id);

// ---------- חיבור לשרת (לא חוסם את המשחק) ----------
let backend = null; // המודול firebase.js אחרי התחברות מוצלחת
let uid = null;
let serverBest = null; // השיא השמור בשרת
let sessionBest = 0; // השיא בדפדפן הזה מאז שנפתח הדף
let saveChain = Promise.resolve();
let lastSaveFailed = false;

function withTimeout(promise, ms = NETWORK_TIMEOUT_MS) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
  ]);
}

const backendReady = (async () => {
  try {
    const mod = await withTimeout(import('./firebase.js'));
    uid = await withTimeout(mod.init());
    const mine = await withTimeout(mod.getMyScore());
    serverBest = mine ? mine.score : null;
    backend = mod;
  } catch (err) {
    console.warn('Firebase לא זמין, משחקים בלי שמירה:', err);
    backend = null;
  }
})();

function personalBest() {
  return Math.max(serverBest ?? 0, sessionBest);
}

// שמירה אחרי כל שלב, רק אם התוצאה גבוהה מהשיא. השמירות רצות אחת אחרי השנייה.
function queueSave(score, stage) {
  sessionBest = Math.max(sessionBest, score);
  saveChain = saveChain.then(async () => {
    await backendReady;
    if (!backend) { lastSaveFailed = true; return; }
    if (!shouldSave(score, serverBest)) return;
    try {
      await withTimeout(backend.saveScore({ nickname: player.nickname, score, stage }));
      serverBest = score;
      lastSaveFailed = false;
    } catch (err) {
      console.warn('שמירה נכשלה:', err);
      lastSaveFailed = true;
    }
  });
  return saveChain;
}

function showSaveStatus(el, savedMsg = '') {
  el.classList.remove('warn');
  el.textContent = 'שומר…';
  saveChain.then(() => {
    if (lastSaveFailed || !backend) {
      el.textContent = NOT_SAVED_MSG;
      el.classList.add('warn');
    } else {
      el.textContent = savedMsg;
    }
  });
}

// ---------- מסכים ----------
let currentScreen = 'start';
let screenBeforeLeaderboard = 'start';

function showScreen(name, focusEl) {
  document.querySelectorAll('.screen').forEach((s) => (s.hidden = s.id !== `screen-${name}`));
  currentScreen = name;
  const screen = $(`screen-${name}`);
  const target = focusEl || screen.querySelector('h1, h2');
  if (target) {
    if (!target.matches('button, input')) target.tabIndex = -1;
    target.focus();
  }
}

// ---------- מצב המשחק ----------
const player = { nickname: '' };
const game = {
  stage: 1,
  total: 0,
  state: null,
  startMs: null,
  timerId: null,
  mismatchId: null,
  stageEndId: null,
};

function stopTimers() {
  clearInterval(game.timerId);
  clearTimeout(game.mismatchId);
  clearTimeout(game.stageEndId);
  game.timerId = null;
  game.mismatchId = null;
  game.stageEndId = null;
}

function startGame() {
  game.stage = 1;
  game.total = 0;
  lastSaveFailed = false;
  startStage();
}

function startStage() {
  stopTimers();
  game.state = createStage(game.stage);
  game.startMs = null;
  buildBoard();
  updateHud();
  showScreen('game', $('board').querySelector('.card'));
  announce(`שלב ${game.stage}. ${game.state.pairs} זוגות.`);
}

function currentSeconds() {
  return elapsedSeconds(game.startMs, Date.now());
}

function updateHud() {
  $('hud-stage').textContent = game.stage;
  $('hud-score').textContent = game.total;
  $('hud-mistakes').textContent = game.state.mistakes;
  $('hud-time').textContent = currentSeconds();
}

function announce(text) {
  $('announcer').textContent = text;
}

// ---------- לוח הקלפים ----------
function buildBoard() {
  const board = $('board');
  board.replaceChildren();
  board.style.setProperty('--cols', BOARD_COLS[game.state.cards.length] || 4);
  game.state.cards.forEach((_, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'card';
    btn.dataset.index = i;
    board.append(btn);
  });
  renderCards();
}

function renderCards() {
  const buttons = $('board').children;
  game.state.cards.forEach((card, i) => {
    const btn = buttons[i];
    const visible = card.open || card.matched;
    // קלף סגור לא מכיל את האימוג'י בכלל, כך שגם קורא מסך לא חושף אותו.
    btn.textContent = visible ? card.emoji : '';
    btn.classList.toggle('open', visible);
    btn.classList.toggle('matched', card.matched);
    btn.setAttribute('aria-label', card.matched
      ? `קלף ${i + 1}: ${card.emoji}, נמצא זוג`
      : visible ? `קלף ${i + 1}: ${card.emoji}` : `קלף ${i + 1}, סגור`);
    btn.setAttribute('aria-disabled', String(card.matched));
  });
}

function onCardClick(index) {
  const s = game.state;
  const result = flipCard(s, index);
  if (result === 'ignored') return;

  if (game.startMs === null) {
    game.startMs = Date.now();
    game.timerId = setInterval(updateHud, 250);
  }
  renderCards();
  updateHud();

  if (result === 'match') {
    announce(`זוג! ${s.matchedPairs} מתוך ${s.pairs}.`);
    if (isStageComplete(s)) finishStage();
  } else if (result === 'mismatch') {
    announce('לא זוג.');
    game.mismatchId = setTimeout(() => {
      closeMismatch(s);
      renderCards();
    }, MISMATCH_DELAY_MS);
  }
}

function finishStage() {
  const seconds = currentSeconds();
  stopTimers();
  const { pairs, mistakes } = game.state;
  const score = stageScore(pairs, mistakes, seconds);
  game.total += score;
  updateHud();
  queueSave(game.total, game.stage);

  $('stage-title').textContent = `שלב ${game.stage} הושלם!`;
  $('bd-base').textContent = pairs * 100;
  $('bd-mistakes').textContent = mistakes ? `−${mistakes * 10}` : '0';
  $('bd-time').textContent = seconds ? `−${seconds * 2}` : '0';
  $('bd-floor').textContent = pairs * 20;
  $('bd-stage').textContent = score;
  $('bd-total').textContent = game.total;
  const isLast = game.stage === LAST_STAGE;
  $('next-btn').textContent = isLast ? 'לסיכום' : 'לשלב הבא';
  showSaveStatus(document.querySelector('#screen-stage .save-status'));

  // השהיה קצרה כדי שהזוג האחרון ייראה לפני המעבר.
  game.stageEndId = setTimeout(() => showScreen('stage', $('next-btn')), 600);
}

function endGame() {
  stopTimers();
  $('final-score').textContent = game.total;
  $('personal-best').textContent = personalBest();
  const status = document.querySelector('#screen-over .save-status');
  showSaveStatus(status);
  saveChain.then(() => ($('personal-best').textContent = personalBest()));
  showScreen('over');
}

// ---------- לוח מובילים ----------
async function showLeaderboard() {
  screenBeforeLeaderboard = currentScreen;
  const list = $('lb-list');
  const status = $('lb-status');
  list.replaceChildren();
  status.classList.remove('warn');
  status.textContent = 'טוען…';
  showScreen('leaderboard');

  await backendReady;
  await saveChain; // כדי שהתוצאה האחרונה תופיע
  if (!backend) {
    status.textContent = 'לוח המובילים לא זמין כרגע (אין חיבור לשרת).';
    status.classList.add('warn');
    return;
  }
  try {
    const rows = await withTimeout(backend.getLeaderboard(10));
    status.textContent = rows.length ? '' : 'עדיין אין תוצאות.';
    for (const row of rows) {
      const li = document.createElement('li');
      if (row.uid === uid) {
        li.className = 'me';
        li.setAttribute('aria-current', 'true');
      }
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = row.nickname; // רק textContent, אף פעם לא innerHTML
      const score = document.createElement('span');
      score.className = 'score';
      score.textContent = row.score;
      li.append(name, score);
      list.append(li);
    }
  } catch (err) {
    console.warn('טעינת לוח המובילים נכשלה:', err);
    status.textContent = 'לא הצלחנו לטעון את לוח המובילים.';
    status.classList.add('warn');
  }
}

// ---------- אירועים ----------
$('start-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('nickname');
  const err = $('nickname-error');
  if (!isValidNickname(input.value)) {
    err.textContent = 'הכינוי צריך להיות באורך 2 עד 12 תווים.';
    err.hidden = false;
    input.setAttribute('aria-invalid', 'true');
    input.focus();
    return;
  }
  err.hidden = true;
  input.removeAttribute('aria-invalid');
  player.nickname = normalizeNickname(input.value);
  startGame();
});

$('board').addEventListener('click', (e) => {
  const btn = e.target.closest('.card');
  if (btn) onCardClick(Number(btn.dataset.index));
});

document.addEventListener('click', (e) => {
  const action = e.target.closest('[data-action]')?.dataset.action;
  if (!action) return;
  if (action === 'leaderboard') showLeaderboard();
  else if (action === 'back') showScreen(screenBeforeLeaderboard);
  else if (action === 'quit') endGame();
  else if (action === 'again') startGame();
  else if (action === 'next') {
    if (game.stage === LAST_STAGE) endGame();
    else { game.stage++; startStage(); }
  }
});
