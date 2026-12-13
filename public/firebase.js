// התחברות אנונימית, שמירת תוצאה ולוח מובילים.
// ה-SDK נטען מ-CDN של Google בגרסה קבועה. כשמעדכנים גרסה – מעדכנים את שלוש השורות יחד.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js';
import {
  getAuth, onAuthStateChanged, signInAnonymously,
} from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js';
import {
  getFirestore, doc, getDoc, setDoc, serverTimestamp,
  collection, query, orderBy, limit, getDocs,
} from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let uid = null;

// מחזיר את ה-uid. אותו דפדפן מקבל את אותו משתמש אנונימי בכל ביקור.
export async function init() {
  const existing = await new Promise((resolve) => {
    const stop = onAuthStateChanged(auth, (user) => { stop(); resolve(user); });
  });
  const user = existing || (await signInAnonymously(auth)).user;
  uid = user.uid;
  return uid;
}

function requireUid() {
  if (!uid) throw new Error('לא מחובר');
  return uid;
}

// התוצאה השמורה של השחקן הנוכחי, או null.
export async function getMyScore() {
  const snap = await getDoc(doc(db, 'scores', requireUid()));
  return snap.exists() ? snap.data() : null;
}

// בדיוק ארבעה שדות, כפי שכללי האבטחה דורשים.
export async function saveScore({ nickname, score, stage }) {
  await setDoc(doc(db, 'scores', requireUid()), {
    nickname,
    score,
    stage,
    updatedAt: serverTimestamp(),
  });
}

export async function getLeaderboard(count = 10) {
  const q = query(collection(db, 'scores'), orderBy('score', 'desc'), limit(count));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ uid: d.id, nickname: d.data().nickname, score: d.data().score }));
}
