# ☁️ CloudPet — ענני, חיית מחמד חכמה למסך של Windows

🌐 **האתר:** https://cloudpet-anani.netlify.app

ענן-רובוט קטן בסגנון פיקסל-ארט שחי על שולחן העבודה:
מטייל על שורת המשימות, קופץ לשבת על חלונות, מציץ מאחורי חלון חדש ומנופף לשלום,
נבהל כשמרימים אותו, מסתחרר כשזורקים אותו, נרדם כשלא נוגעים בו — ועונה על שאלות בקול.

## מה יש בפנים

| חלק | איפה | מה זה עושה |
|---|---|---|
| האפליקציה (Electron) | `src/main/` | חלון שקוף מעל המסך, אייקון ליד השעון, קיצור מקלדת, הפעלה עם Windows |
| מעקב חלונות | `src/main/windowWatcher.js` | PowerShell + Win32 API שמדווח איפה כל חלון פתוח, בלי מודולים נייטיב |
| החיה | `src/renderer/pet/pet.js` | פיזיקה, גרירה, טלטול (סחרחורת ובחילה), נפילה, הצצה מחלונות, ליטוף, שינה, ריקוד, תגובות לעכבר. `PetCore.perform(cmd)` מריץ פעולה שנבחרה ב-`/` בצ'אט |
| הציור | `src/renderer/shared/sprite.js` | הדמות מצוירת בקוד (פיקסל-ארט), כולל 15 הבעות פנים |
| צ'אט וקול | `src/renderer/shared/chatui.js`, `src/renderer/pet/chat.js`, `src/renderer/stt/` | הקלטה ← Whisper מקומי (זיהוי דיבור) ← תשובה בטקסט (אפשר גם הקראה) |
| מוח | `src/renderer/shared/brain.js` | Gemma 4 דרך Ollama, על המחשב שלך. זוכר עובדות עליך |
| חשבון + הגדרות | `src/renderer/settings/`, `src/main/accounts.js` | יצירת חשבון וכניסה, הצג חיה ON/OFF ועוד |
| אימון המודל | `training/` | Dataset, הרחבה אוטומטית, Fine-tune עם LoRA, ייצוא ל-Ollama |
| אתר | `website/` | דף נחיתה עם כפתור הורדה וחיה חיה שאפשר לגרור |

## הפעלה בפיתוח

```bash
cd desktop-pet
npm install
npm start
```

(מעקב החלונות עובד רק ב-Windows. במערכות אחרות החיה חיה רק על "הרצפה".)

## המוח: Ollama + Gemma 4 (חינמי)

1. מתקינים את [Ollama](https://ollama.com/download/windows).
2. באפליקציה המודל `gemma4:e2b` יורד לבד (אפשר גם: הגדרות ← "מוח" ← **הורד את המודל**).

המוח (`src/renderer/shared/brain.js`) משותף למחשב ולטלפון:
- לכל שאלה הוא בוחר את הדוגמאות הכי דומות מתוך בנק דוגמאות בעברית (`examples-he.js`).
- תשובות שקיבלו 👍 הופכות לדוגמאות, ותשובות שקיבלו 👎 לא נשלחות שוב למודל.
- תמונות, וגם כמה תמונות מתוך סרטונים, נשלחות למודל הראייה. טקסט מקבצי PDF, Word וטקסט נקרא ונשלח יחד עם השאלה.

## אימון

```bash
cd training
node build_dataset.js cloudpet-feedback.jsonl   # הדוגמאות + הדירוגים שייצאת מההגדרות
ollama create cloudpet -f Modelfile.quick       # בלי GPU: Gemma 4 עם האישיות והדוגמאות
# אימון אמיתי (LoRA) צריך כרטיס NVIDIA או Google Colab חינמי:
pip install -r requirements.txt
python finetune.py --base google/gemma-4-E2B-it --epochs 3
```
`dpo.jsonl` מכיל זוגות של תשובה טובה מול תשובה לא טובה, מתוך הלייקים והדיסלייקים, לאימון העדפות.

## ענני לאנדרואיד (`mobile/`)

אפליקציית Capacitor: ענני חי בראש המסך, והצ'אט מתחתיו. הצ'אט הוא אותו מסך כמו במחשב.
המוח הוא אחד משניים:
- Ollama שרץ על המחשב, דרך ה-Wi-Fi. במחשב: הגדרות ← "חיבור לטלפון".
- הענן של Ollama, עם מפתח API של המשתמש עצמו.

**ענני על מסך הטלפון:** בהגדרות יש מתג שמוציא את ענני מהאפליקציה לכל מסך הטלפון, גם מעל אפליקציות אחרות.
זה דורש הרשאת "הצגה מעל אפליקציות אחרות". הקוד הנייטיב נמצא ב-`mobile/native/`: תוסף Capacitor ושירות שמצייר את החיה בחלון מעל המסך.
`tools/patch-android.js` מעתיק אותו לפרויקט ומוסיף את ההרשאות.
את התמונות מציירת האפליקציה עצמה (`web/overlay.js`) עם אותו ספרייט, כך שהדמות זהה בכל מקום.

ה-APK נבנה ב-GitHub Actions ונבדק באמולטור.

## חשבון

בפתיחה הראשונה יוצרים חשבון עם שם, שם משתמש וסיסמה. החשבון נשמר רק על המחשב
(`%APPDATA%/CloudPet/accounts.json`), והסיסמה נשמרת כ-hash של scrypt ולא כטקסט.
אחרי הכניסה מופיעות ההגדרות, כולל "הצג חיית מחמד" ON/OFF.

## בניית ה-EXE ופרסום

כל push לתיקייה `desktop-pet/` בענף `claude/vibrant-einstein-vmqxjg` עושה שלושה דברים ב-GitHub Actions:
- בונה את ההתקנה ל-Windows ואת ה-APK.
- מריץ בדיקות על Windows אמיתי ועל אמולטור Android.
- אם בהודעת ה-commit כתוב `[release]`, מפרסם Release בשם `pet-v<version>` עם `CloudPet-Setup.exe` ו-`CloudPet.apk`.

כדי לצאת בגרסה חדשה מעלים את `version` ב-`package.json` וב-`mobile/package.json`.

## האתר

האתר באוויר בכתובת https://cloudpet-anani.netlify.app (מתארח ב-Netlify, הקבצים בתיקייה `website/`).
כדי שגוגל יאנדקס אותו: [Google Search Console](https://search.google.com/search-console) ← מוסיפים את הכתובת.
