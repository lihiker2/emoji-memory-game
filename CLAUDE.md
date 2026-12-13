# CLAUDE.md – הנחיות קבועות לפרויקט

מסמך הדרישות המחייב הוא `PRD.md`. כל שינוי חייב להתאים לו.

## עקרונות
- HTML, CSS ו-JavaScript (ES modules) בלבד. בלי framework, בלי bundler, בלי שלב build ובלי `package.json` עם תלויות.
- לא מוסיפים תכונות שלא מופיעות ב-PRD.
- Firebase SDK נטען מ-CDN של Google (`https://www.gstatic.com/firebasejs/<גרסה>/...`) בגרסה קבועה אחת בכל הקבצים.
- ממשק בעברית, `dir="rtl"`. הלוח חייב להיראות בלי גלילה אופקית מרוחב 360px.

## מבנה הקבצים
| קובץ | תפקיד |
|---|---|
| `public/game.js` | לוגיקה טהורה: שלבים, ניקוד, מצב הלוח. בלי DOM ובלי Firebase. |
| `public/app.js` | מסכים, אירועים ושעון. |
| `public/firebase.js` | התחברות אנונימית, שמירת תוצאה, לוח מובילים. |
| `public/firebase-config.js` | הגדרות ה-Web App (מזהים ציבוריים, לא סודות). |
| `tests/game.test.js` | בדיקות ל-`game.js`, מריצים ב-`node --test`. |
| `firestore.rules` | כללי אבטחה. מודבקים ידנית ב-Firebase Console. |
| `firebase.json` | הגדרות Hosting. |
| `.github/workflows/deploy.yml` | פרסום Hosting בכל push ל-main. |

## בדיקות
- לפני כל commit שנוגע ל-`game.js`: `node --test`.
- `game.js` חייב להישאר טהור כדי שאפשר יהיה לבדוק אותו ב-Node.

## אבטחה
- אסור להכניס סודות למאגר. מפתח ה-Service Account נמצא רק ב-GitHub Secret בשם `FIREBASE_SERVICE_ACCOUNT`.
- הכינוי מוצג רק דרך `textContent`, אף פעם לא דרך `innerHTML`.
- ה-workflow מפרסם רק Hosting (`--only hosting`). את `firestore.rules` מדביקים ידנית.
- כל שינוי במבנה המסמך `scores/{uid}` מחייב עדכון של `firestore.rules`.
