# משחק זיכרון אימוג'ים

משחק זיכרון בדפדפן, בעברית, למחשב ולטלפון. 6 שלבים שהולכים וגדלים ולוח מובילים משותף.
הדרישות המלאות נמצאות ב-[PRD.md](PRD.md).

## הרצה מקומית
אין שלב build. צריך רק שרת קבצים סטטי (ES modules לא נטענים מ-`file://`):

```bash
cd public && python3 -m http.server 8000
```

ואז לפתוח את http://localhost:8000

## בדיקות
```bash
node --test
```

## מבנה
```
public/index.html, style.css   המסכים והעיצוב
public/game.js                 לוגיקה טהורה (נבדקת)
public/app.js                  מסכים ואירועים
public/firebase.js             התחברות, שמירה, לוח מובילים
public/firebase-config.js      הגדרות ה-Web App
tests/game.test.js             בדיקות
firestore.rules                כללי אבטחה (מודבקים ידנית ב-Console)
firebase.json                  הגדרות Hosting
.github/workflows/deploy.yml   פרסום אוטומטי ל-Firebase Hosting
```

## פרסום
כל push ל-`main` מפרסם את `public/` ל-Firebase Hosting.
דרוש GitHub Secret בשם `FIREBASE_SERVICE_ACCOUNT` שמכיל את קובץ ה-JSON של Service Account.
