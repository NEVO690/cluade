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
| החיה | `src/renderer/pet/pet.js` | פיזיקה, גרירה, נפילה, הצצה מחלונות, ליטוף, שינה, ריקוד, תגובות לעכבר |
| הציור | `src/renderer/shared/sprite.js` | הדמות מצוירת בקוד (פיקסל-ארט), כולל 15 הבעות פנים |
| צ'אט וקול | `src/renderer/pet/chat.js`, `src/renderer/stt/` | הקלטה ← Whisper מקומי (זיהוי דיבור) ← תשובה בטקסט (אפשר גם הקראה) |
| מוח | `src/main/brain.js` | Qwen דרך Ollama, על המחשב שלך. זוכר עובדות עליך |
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

## המוח: Ollama + Qwen (חינמי)

1. מתקינים את [Ollama](https://ollama.com/download/windows).
2. באפליקציה: הגדרות ← "מוח" ← **הורד את המודל** (ברירת מחדל `qwen3:4b`, בערך 2.5GB).

כדי לתת לחיה אישיות קבועה גם בלי אימון:
```bash
ollama create cloudpet -f training/Modelfile.quick
```
ואז בוחרים בהגדרות את המודל `cloudpet`.

## אימון המודל שיהיה ממש טוב

```bash
cd training
pip install -r requirements.txt
# 1) מגדילים את ה-dataset עם מודל "מורה" גדול (בודקים את התוצאה ידנית!)
python expand_dataset.py --teacher qwen3:14b --count 300
# 2) מאמנים LoRA (צריך כרטיס NVIDIA, או Google Colab חינמי עם T4)
python finetune.py --base Qwen/Qwen3-1.7B --epochs 3
# 3) ממירים ל-GGUF עם llama.cpp ומכווצים
python llama.cpp/convert_hf_to_gguf.py cloudpet-merged --outfile cloudpet-f16.gguf
llama.cpp/build/bin/llama-quantize cloudpet-f16.gguf cloudpet-q4_k_m.gguf Q4_K_M
# 4) יוצרים מודל Ollama ובוחרים "cloudpet" בהגדרות
ollama create cloudpet -f Modelfile
```

## חשבון

בפתיחה הראשונה יוצרים חשבון עם שם, שם משתמש וסיסמה. החשבון נשמר רק על המחשב
(`%APPDATA%/CloudPet/accounts.json`), והסיסמה נשמרת כ-hash של scrypt ולא כטקסט.
אחרי הכניסה מופיעות ההגדרות, כולל "הצג חיית מחמד" ON/OFF.

## בניית ה-EXE ופרסום

כל push לתיקייה `desktop-pet/` בענף `claude/vibrant-einstein-vmqxjg` בונה את ההתקנה ב-GitHub Actions
(על מחשב Windows) ומעדכן את ה-Release `pet-v<version>` עם `CloudPet-Setup.exe`.
כדי לצאת בגרסה חדשה מעלים את `version` ב-`package.json`.

## האתר

האתר באוויר בכתובת https://cloudpet-anani.netlify.app (מתארח ב-Netlify, הקבצים בתיקייה `website/`).
כדי שגוגל יאנדקס אותו: [Google Search Console](https://search.google.com/search-console) ← מוסיפים את הכתובת.
