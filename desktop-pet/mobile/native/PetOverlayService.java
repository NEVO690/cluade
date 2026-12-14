package com.cloudpet.anani;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Base64;
import android.util.DisplayMetrics;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.view.WindowMetrics;
import android.widget.ImageView;
import android.widget.TextView;
import java.io.File;
import java.io.FileInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;
import java.util.Random;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The pet on the phone screen: a small window over all apps that walks along the bottom
 * of the screen, peeks from the sides, sits, dances and sleeps; it is scared when picked
 * up, gets dizzy and sick when shaken, and hurts its legs when it falls from high up.
 * Tap = it waves; double tap = opens the chat.
 * Its pictures are drawn by the web app (the same pixel sprite as everywhere) and saved
 * to a file, so the service can come back on its own.
 */
public class PetOverlayService extends Service {
    static final String FRAMES_FILE = "pet-frames.json";
    static final String CHANNEL = "pet";
    static volatile PetOverlayService instance;

    private final Handler h = new Handler(Looper.getMainLooper());
    private final Random rnd = new Random();
    private WindowManager wm;
    private ImageView view;
    private TextView bubble;
    private WindowManager.LayoutParams lp, blp;
    private final Map<String, Bitmap[]> frames = new HashMap<>();
    private float scale = 2.5f;
    private String name = "ענני";
    private int k = 6, petW = 240, petH = 288;
    private int screenW = 1080, screenH = 2000, floorY = 1700;
    private float dp = 3f;

    // state
    private float x, y, vx, vy, t, dur = 2f, targetX, fallTop;
    private int facing = 1;
    private String mode = "idle";
    private String external = "idle";
    private long lastTouch = SystemClock.uptimeMillis();
    private long lastTick = SystemClock.uptimeMillis();
    private long bubbleUntil = 0;
    private Bitmap shown;
    private boolean thrown;
    private float throwSpeed, shaken;
    private int peekSide, peekPhase;
    private boolean saidPeek;
    private boolean hurtOnLand;

    // touch
    private boolean down, moved;
    private float downX, downY, offX, offY;
    private long lastTap;
    private final ArrayDeque<float[]> samples = new ArrayDeque<>();
    private final Shake shake = new Shake();

    private static class Shake {
        float px, py, level, saidAt, last;
        int dx, dy, said;
        final ArrayDeque<Float> flips = new ArrayDeque<>();
        void reset(float x, float y) { px = x; py = y; dx = 0; dy = 0; level = 0; said = 0; saidAt = 0; last = -9; flips.clear(); }
    }

    // ------------------------------------------------------------------ lifecycle
    @Override public IBinder onBind(Intent intent) { return null; }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        dp = getResources().getDisplayMetrics().density;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (!foreground()) { stopSelf(); return START_NOT_STICKY; }
        if (!Settings.canDrawOverlays(this)) { stopSelf(); return START_NOT_STICKY; }
        float newScale = intent != null ? intent.getFloatExtra("scale", scale) : scale;
        if (intent != null && intent.getStringExtra("name") != null) name = intent.getStringExtra("name");
        boolean reload = intent == null || intent.getBooleanExtra("reload", false) || frames.isEmpty() || newScale != scale;
        scale = newScale;
        if (reload && !loadFrames()) { stopSelf(); return START_NOT_STICKY; }
        if (view == null) addWindows(); else resizeWindow();
        return START_STICKY;
    }

    private boolean foreground() {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm.getNotificationChannel(CHANNEL) == null) {
                NotificationChannel ch = new NotificationChannel(CHANNEL, "ענני על המסך", NotificationManager.IMPORTANCE_LOW);
                ch.setShowBadge(false);
                nm.createNotificationChannel(ch);
            }
            PendingIntent open = PendingIntent.getActivity(this, 0, launchIntent(), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            Notification n = new Notification.Builder(this, CHANNEL)
                .setSmallIcon(getApplicationInfo().icon)
                .setContentTitle(name + " מסתובב על המסך ☁️")
                .setContentText("הקש פעמיים על " + name + " כדי לדבר איתו. אפשר להסתיר אותו בהגדרות של האפליקציה.")
                .setContentIntent(open)
                .setOngoing(true)
                .build();
            if (Build.VERSION.SDK_INT >= 34) startForeground(7, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            else startForeground(7, n);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @Override
    public void onDestroy() {
        h.removeCallbacksAndMessages(null);
        try { if (view != null) wm.removeView(view); } catch (Exception ignored) { }
        try { if (bubble != null) wm.removeView(bubble); } catch (Exception ignored) { }
        view = null; bubble = null;
        instance = null;
        super.onDestroy();
    }

    @Override
    public void onConfigurationChanged(Configuration c) {
        super.onConfigurationChanged(c);
        measure();
        x = clamp(x, 0, screenW - petW);
        if (!mode.equals("drag")) startFall(0, 0, false);
    }

    // ------------------------------------------------------------------ pictures
    private boolean loadFrames() {
        try {
            File f = new File(getFilesDir(), FRAMES_FILE);
            if (!f.exists()) return false;
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            try (FileInputStream in = new FileInputStream(f)) {
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
            }
            JSONObject root = new JSONObject(new String(bo.toByteArray(), StandardCharsets.UTF_8));
            int w = root.optInt("w", 40), hh = root.optInt("h", 48);
            k = Math.max(2, Math.round(scale * dp));
            petW = w * k; petH = hh * k;
            JSONObject fr = root.getJSONObject("frames");
            frames.clear();
            shown = null;
            Iterator<String> keys = fr.keys();
            while (keys.hasNext()) {
                String key = keys.next();
                JSONArray arr = fr.getJSONArray(key);
                Bitmap[] list = new Bitmap[arr.length()];
                for (int i = 0; i < arr.length(); i++) {
                    String s = arr.getString(i);
                    int comma = s.indexOf(',');
                    byte[] png = Base64.decode(comma >= 0 ? s.substring(comma + 1) : s, Base64.DEFAULT);
                    Bitmap b = BitmapFactory.decodeByteArray(png, 0, png.length);
                    list[i] = Bitmap.createScaledBitmap(b, petW, petH, false);
                    if (list[i] != b) b.recycle();
                }
                frames.put(key, list);
            }
            return frames.containsKey("idle");
        } catch (Exception e) {
            return false;
        }
    }

    private void measure() {
        int nav = 0;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowMetrics m = wm.getCurrentWindowMetrics();
            Rect b = m.getBounds();
            screenW = b.width(); screenH = b.height();
            nav = m.getWindowInsets().getInsetsIgnoringVisibility(WindowInsets.Type.navigationBars()).bottom;
        } else {
            DisplayMetrics dm = new DisplayMetrics();
            wm.getDefaultDisplay().getRealMetrics(dm);
            screenW = dm.widthPixels; screenH = dm.heightPixels;
            int id = getResources().getIdentifier("navigation_bar_height", "dimen", "android");
            if (id > 0) nav = getResources().getDimensionPixelSize(id);
        }
        floorY = screenH - nav - petH + Math.round(2 * dp);
    }

    private void addWindows() {
        measure();
        int type = WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY;
        int fl = WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS
            | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL;

        view = new ImageView(this);
        view.setScaleType(ImageView.ScaleType.FIT_XY);
        view.setOnTouchListener(this::onTouch);
        view.setContentDescription(name);
        lp = new WindowManager.LayoutParams(petW, petH, type, fl, PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.TOP | Gravity.START;
        x = screenW * 0.65f; y = floorY - petH * 3;
        lp.x = Math.round(x); lp.y = Math.round(y);
        lp.setTitle("CloudPet overlay");
        wm.addView(view, lp);

        bubble = new TextView(this);
        bubble.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        bubble.setTextColor(Color.rgb(20, 26, 68));
        bubble.setMaxWidth(Math.round(230 * dp));
        bubble.setPadding(Math.round(12 * dp), Math.round(7 * dp), Math.round(12 * dp), Math.round(7 * dp));
        bubble.setGravity(Gravity.CENTER);
        bubble.setTextDirection(View.TEXT_DIRECTION_FIRST_STRONG);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.WHITE);
        bg.setCornerRadius(16 * dp);
        bg.setStroke(Math.round(2.5f * dp), Color.rgb(47, 61, 150));
        bubble.setBackground(bg);
        bubble.setVisibility(View.GONE);
        blp = new WindowManager.LayoutParams(WindowManager.LayoutParams.WRAP_CONTENT, WindowManager.LayoutParams.WRAP_CONTENT, type,
            fl | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE, PixelFormat.TRANSLUCENT);
        blp.gravity = Gravity.TOP | Gravity.START;
        blp.setTitle("CloudPet bubble");
        wm.addView(bubble, blp);

        startFall(0, 0, false);
        say(pick("היי! עכשיו אני גר אצלך על המסך ☁️", "יששש! יצאתי מהאפליקציה! 🎉", "וואו, כמה מקום יש פה! 😮"), 3500);
        lastTick = SystemClock.uptimeMillis();
        h.post(tick);
    }

    private void resizeWindow() {
        measure();
        lp.width = petW; lp.height = petH;
        shown = null;
        try { wm.updateViewLayout(view, lp); } catch (Exception ignored) { }
        startFall(0, 0, false);
    }

    // ------------------------------------------------------------------ the loop
    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (view == null) return;
            long nowMs = SystemClock.uptimeMillis();
            float dt = Math.min(0.05f, (nowMs - lastTick) / 1000f);
            lastTick = nowMs;
            update(dt);
            lp.x = Math.round(x); lp.y = Math.round(y);
            view.setScaleX(facing);
            try { wm.updateViewLayout(view, lp); } catch (Exception ignored) { }
            placeBubble(nowMs);
            h.postDelayed(this, 33);
        }
    };

    private float sec() { return SystemClock.uptimeMillis() / 1000f; }

    private void setMode(String m, float d) { mode = m; t = 0; dur = d; }

    private void frame(String key, int i) {
        Bitmap[] list = frames.get(key);
        if (list == null || list.length == 0) list = frames.get("idle");
        if (list == null || list.length == 0) return;
        Bitmap b = list[((i % list.length) + list.length) % list.length];
        if (b != shown) { shown = b; view.setImageBitmap(b); }
    }

    private void update(float dt) {
        t += dt;
        float now = sec();
        boolean busy = external.equals("thinking") || external.equals("talking") || external.equals("recording");
        switch (mode) {
            case "idle":
                if (external.equals("thinking")) frame("think", 0);
                else if (external.equals("talking")) frame("talk", (int) (now * 8));
                else if (external.equals("recording")) frame("surprised", 0);
                else frame(Math.sin(now * 0.9) > 0.985 ? "blink" : "idle", (int) (now * 2));
                if (t > dur && !busy) chooseNext();
                break;
            case "walk": {
                float speed = 26 * k;
                float dir = Math.signum(targetX - x);
                if (dir != 0) facing = dir > 0 ? 1 : -1;
                x += dir * speed * dt;
                frame("walk", (int) (t * 8));
                if (Math.abs(targetX - x) < speed * dt + 1 || t > dur) { x = clamp(x, -petW, screenW); setMode("idle", rand(1, 3)); }
                if (busy) setMode("idle", 2);
                break;
            }
            case "sit": frame("sit", 0); if (t > dur) setMode("idle", 1); break;
            case "sleep":
                frame("sleep", 0);
                if (busy) wake();
                break;
            case "wake": frame("surprised", 0); if (t > dur) setMode("idle", 1); break;
            case "dance":
                frame("dance", (int) (t * 4));
                facing = ((int) (t * 3)) % 2 == 0 ? 1 : -1;
                if (t > dur) setMode("idle", 2);
                break;
            case "wave": frame("wave", (int) (t * 6)); if (t > dur) setMode("idle", 2); break;
            case "love": frame("love", (int) (t * 4)); if (t > dur) setMode("idle", 1); break;
            case "sad": frame("sad", 0); if (t > dur) setMode("idle", 1); break;
            case "stretch": frame(t < 1.4 ? "stretch" : "idle", 0); if (t > dur) setMode("idle", 1); break;
            case "scared": frame("drag", (int) (t * 10)); if (t > dur) setMode("idle", 1); break;
            case "dizzy":
                if (t < 1.2 && shaken < 0) { frame("drag", (int) (t * 12)); facing = ((int) (t * 16)) % 2 == 0 ? 1 : -1; }
                else frame("dizzy", (int) (t * 3));
                if (t > dur) { shaken = 0; setMode("idle", 1); }
                break;
            case "hurt": frame("hurt", (int) (t * 3)); if (t > dur) setMode("idle", 1.5f); break;
            case "drag": {
                boolean shaking = now - shake.last < 0.35f;
                if (shaking) frame("dizzy", (int) (t * 6));
                else if (shake.level > 3) frame("sad", 0);
                else frame("drag", (int) (t * 10));
                if (shaking) facing = ((int) (t * 14)) % 2 == 0 ? 1 : -1;
                if (t > 0.6f && shake.level <= 0 && t - dt <= 0.6f) say(pick("אההה! תוריד אותי!", "גבוה מדי! 😱", "אני מפחד גבהים!", "הצילו!!"), 1800);
                break;
            }
            case "fall":
                frame("drag", (int) (t * 10));
                vy += 2600 * dp * dt;
                x += vx * dt; y += vy * dt;
                vx *= 0.995f;
                if (x < 0) { x = 0; vx = -vx * 0.5f; }
                if (x > screenW - petW) { x = screenW - petW; vx = -vx * 0.5f; }
                if (y < fallTop) fallTop = y;
                if (y >= floorY) land();
                break;
            case "peek":
                updatePeek(dt);
                break;
            default:
                setMode("idle", 1);
        }
    }

    private void chooseNext() {
        float idleFor = (SystemClock.uptimeMillis() - lastTouch) / 1000f;
        if (idleFor > 120 && rnd.nextFloat() < 0.4f) { setMode("sleep", 9999); say("Zzz... 😴", 2000); return; }
        float r = rnd.nextFloat();
        if (r < 0.42f) walkTo(rand(petW * 0.2f, screenW - petW * 1.2f));
        else if (r < 0.56f) setMode("sit", rand(4, 9));
        else if (r < 0.64f) setMode("dance", 3);
        else if (r < 0.72f) setMode("stretch", 2.4f);
        else if (r < 0.84f) startPeek();
        else setMode("idle", rand(2, 4));
    }

    private void walkTo(float tx) { targetX = clamp(tx, 0, screenW - petW); setMode("walk", 20); }

    private void wake() { setMode("wake", 1.2f); say(pick("אה? מה? הייתי ער! 😳", "מי העיר אותי?"), 2000); }

    // hide behind the side of the screen, then peek out and wave
    private void startPeek() {
        peekSide = x + petW / 2f < screenW / 2f ? -1 : 1;
        peekPhase = 0;
        saidPeek = false;
        setMode("peek", 30);
    }

    private void updatePeek(float dt) {
        float speed = 30 * k;
        float hidden = peekSide < 0 ? -petW - 4 : screenW + 4;
        float out = peekSide < 0 ? -petW * 0.55f : screenW - petW * 0.45f;
        switch (peekPhase) {
            case 0: // walk off the screen
                facing = peekSide;
                x += peekSide * speed * dt;
                frame("walk", (int) (t * 8));
                if ((peekSide < 0 && x <= hidden) || (peekSide > 0 && x >= hidden)) { x = hidden; peekPhase = 1; t = 0; dur = rand(1.5f, 4); }
                break;
            case 1: // wait behind the edge
                frame("idle", 0);
                if (t > dur) { peekPhase = 2; t = 0; }
                break;
            case 2: // peek out
                facing = -peekSide;
                x += (out - x) * Math.min(1, dt * 4);
                frame(t < 0.8f ? "surprised" : t < 1.6f ? "idle" : "wave", (int) (t * 6));
                if (t > 1.6f && !saidPeek) { saidPeek = true; say(pick("קוקו! 👀", "מציץ... 👀", "מצאת אותי! 🙈", "היי! מה אתה עושה? 😄"), 2400); }
                if (t > 3.6f) { peekPhase = 3; t = 0; targetX = peekSide < 0 ? rand(petW * 0.3f, screenW * 0.4f) : rand(screenW * 0.5f, screenW - petW * 1.3f); }
                break;
            default: // come back in
                walkTo(targetX);
        }
    }

    // ------------------------------------------------------------------ physics
    private void startFall(float fvx, float fvy, boolean wasThrown) {
        setMode("fall", 30);
        vx = fvx; vy = fvy; thrown = wasThrown;
        fallTop = y;
    }

    private void land() {
        y = floorY;
        float impact = vy;
        vx = 0; vy = 0;
        float drop = (floorY - fallTop) / petH;
        int severity = drop < 3 ? 0 : drop < 5 ? 1 : 2;
        boolean wasThrown = thrown;
        thrown = false;
        if (hurtOnLand) { hurtOnLand = false; severity = Math.max(severity, 2); }
        float sh = shaken;
        shaken = 0;
        if (sh >= 1 && severity == 0) {
            setMode("dizzy", Math.min(6, 2 + sh * 0.5f));
            say(sh > 6 ? pick("אני לא מרגיש טוב בכלל... 🤢", "למה עשית את זה?! 😵‍💫") : pick("העולם עוד מסתובב... 😵", "וואו, איזה סחרחורת", "אל תעשה את זה שוב!"), 2400);
        } else if (severity > 0) {
            setMode("hurt", severity == 2 ? 3.2f : 2);
            say(severity == 2 ? pick("אייייי! הרגליים שלי! 😭", "אאוץ׳!! זה היה גבוה מדי!", "אני חושב ששברתי משהו 🤕")
                : pick("איי! הרגליים 😣", "אאוץ׳... נחיתה כואבת", "אוי אוי אוי 🦵"), 2400);
        } else if (wasThrown && throwSpeed / dp > 1300) {
            setMode("dizzy", 2.4f);
            say(pick("אוי הראש שלי...", "מסתובב לי הכל 😵", "עוד פעם? לא!"), 2200);
        } else if (wasThrown && impact / dp > 900) {
            setMode("sad", 1.2f);
            say(pick("אאוץ׳!", "היי! זה כאב 😤", "פיו..."), 1800);
        } else {
            setMode("idle", rand(0.6f, 1.5f));
        }
    }

    // ------------------------------------------------------------------ touch
    private boolean onTouch(View v, MotionEvent e) {
        float rx = e.getRawX(), ry = e.getRawY();
        float now = sec();
        switch (e.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                down = true; moved = false;
                downX = rx; downY = ry;
                offX = x - rx; offY = y - ry;
                samples.clear();
                shake.reset(rx, ry);
                lastTouch = SystemClock.uptimeMillis();
                return true;
            case MotionEvent.ACTION_MOVE:
                if (!down) return true;
                if (!moved && Math.hypot(rx - downX, ry - downY) > 10 * dp) {
                    moved = true;
                    setMode("drag", 999);
                }
                if (moved) {
                    x = clamp(rx + offX, -petW * 0.3f, screenW - petW * 0.7f);
                    y = clamp(ry + offY, 0, floorY);
                    samples.addLast(new float[] { now, rx, ry });
                    while (samples.size() > 2 && now - samples.peekFirst()[0] > 0.1f) samples.removeFirst();
                    detectShake(rx, ry, now);
                }
                return true;
            case MotionEvent.ACTION_UP:
            case MotionEvent.ACTION_CANCEL:
                if (!down) return true;
                down = false;
                lastTouch = SystemClock.uptimeMillis();
                if (moved) {
                    float tvx = 0, tvy = 0;
                    if (samples.size() > 1) {
                        float[] a = samples.peekFirst(), b = samples.peekLast();
                        float d = Math.max(0.016f, b[0] - a[0]);
                        tvx = (b[1] - a[1]) / d; tvy = (b[2] - a[2]) / d;
                    }
                    float max = 2600 * dp;
                    tvx = clamp(tvx, -max, max); tvy = clamp(tvy, -max, max);
                    throwSpeed = (float) Math.hypot(tvx, tvy);
                    float lvl = shake.level;
                    startFall(tvx * 0.6f, tvy * 0.6f, throwSpeed / dp > 500);
                    shaken = lvl;
                } else if (e.getActionMasked() == MotionEvent.ACTION_UP) {
                    tapped();
                }
                return true;
        }
        return false;
    }

    // shaking = the finger keeps flipping direction quickly
    private void detectShake(float rx, float ry, float now) {
        float th = 6 * dp;
        float ddx = rx - shake.px, ddy = ry - shake.py;
        if (Math.abs(ddx) > th) { int d = ddx > 0 ? 1 : -1; if (shake.dx != 0 && d != shake.dx) shake.flips.addLast(now); shake.dx = d; shake.px = rx; }
        if (Math.abs(ddy) > th) { int d = ddy > 0 ? 1 : -1; if (shake.dy != 0 && d != shake.dy) shake.flips.addLast(now); shake.dy = d; shake.py = ry; }
        while (!shake.flips.isEmpty() && now - shake.flips.peekFirst() > 1.2f) shake.flips.removeFirst();
        if (shake.flips.size() < 4) return;
        shake.level = Math.min(12, shake.level + 0.1f);
        shake.last = now;
        int stage = shake.level >= 7 ? 2 : shake.level >= 3 ? 1 : 0;
        if (stage >= shake.said && now - shake.saidAt > 0.9f) {
            shake.said = stage + 1; shake.saidAt = now;
            if (stage == 0) say(pick("היי! מה אתה מטלטל אותי?! 😵", "וואו וואו וואו!", "תפסיק לנער!!"), 1600);
            else if (stage == 1) say(pick("אני מרגיש בחילה... 🤢", "הכל מסתובב לי! 😵‍💫", "די!! אני לא שייק!"), 1600);
            else say(pick("אני הולך להקיא!!! 🤮", "הצילווו! המוח שלי מתערבב!", "מספיק!!! 😭"), 1600);
        }
    }

    private void tapped() {
        long nowMs = SystemClock.uptimeMillis();
        boolean dbl = nowMs - lastTap < 400;
        lastTap = nowMs;
        if (dbl) { openApp(); return; }
        if (mode.equals("sleep")) { wake(); return; }
        if (mode.equals("fall") || mode.equals("peek")) return;
        setMode("wave", 1.6f);
        say(pick("היי! 👋", "מה נשמע? 😊", "דגדגת אותי 🙈", "הקש עליי פעמיים ונדבר!"), 2200);
    }

    private Intent launchIntent() {
        Intent i = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (i == null) i = new Intent();
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED);
        return i;
    }

    private void openApp() {
        setMode("love", 1.2f);
        say(pick("בוא נדבר! 💬", "אני כאן! 😊"), 1500);
        try { startActivity(launchIntent()); } catch (Exception ignored) { }
    }

    // ------------------------------------------------------------------ from the app
    void say(String text, int ms) {
        if (bubble == null || text == null || text.isEmpty()) return;
        bubble.setText(text.length() > 140 ? text.substring(0, 137) + "..." : text);
        bubble.setVisibility(View.VISIBLE);
        bubbleUntil = SystemClock.uptimeMillis() + ms;
        placeBubble(SystemClock.uptimeMillis());
    }

    private void placeBubble(long nowMs) {
        if (bubble == null || bubble.getVisibility() != View.VISIBLE) return;
        if (nowMs > bubbleUntil) { bubble.setVisibility(View.GONE); return; }
        int bw = bubble.getWidth(), bh = bubble.getHeight();
        if (bw == 0) { bubble.measure(View.MeasureSpec.UNSPECIFIED, View.MeasureSpec.UNSPECIFIED); bw = bubble.getMeasuredWidth(); bh = bubble.getMeasuredHeight(); }
        float cx = clamp(x, 0, screenW - petW) + petW / 2f;
        int bx = Math.round(clamp(cx - bw / 2f, 4 * dp, screenW - bw - 4 * dp));
        int by = Math.round(Math.max(4 * dp, y - bh + petH * 0.08f));
        if (blp.x != bx || blp.y != by) {
            blp.x = bx; blp.y = by;
            try { wm.updateViewLayout(bubble, blp); } catch (Exception ignored) { }
        }
    }

    void setExternal(String s) {
        external = s == null ? "idle" : s;
        lastTouch = SystemClock.uptimeMillis();
        if (external.equals("love")) { if (isCalm()) setMode("love", 2); external = "idle"; }
        else if (external.equals("sad")) { if (isCalm()) setMode("sad", 2); external = "idle"; }
        else if (!external.equals("idle") && mode.equals("sleep")) wake();
    }

    private boolean isCalm() { return !mode.equals("drag") && !mode.equals("fall") && !mode.equals("peek"); }

    void perform(String cmd) {
        lastTouch = SystemClock.uptimeMillis();
        if (mode.equals("drag")) return;
        if (mode.equals("peek")) x = clamp(x, 0, screenW - petW);
        switch (cmd) {
            case "wave": setMode("wave", 2); say(pick("היי! 👋", "שלום שלום!"), 2000); break;
            case "dance": setMode("dance", 5); say(pick("🎶 לה לה לה 🎶", "תסתכל על המהלכים! 💃"), 2200); break;
            case "jump": startFall(0, -900 * dp, false); say(pick("יאהו!", "וווי! ✨"), 1400); break;
            case "peek": startPeek(); break;
            case "fall":
                y = Math.max(0, floorY - petH * 6f);
                x = clamp(x, 0, screenW - petW);
                hurtOnLand = true;
                startFall(0, 0, false);
                fallTop = y;
                say("אוי לא... אני נופל!! 😱", 1500);
                break;
            case "hurt": setMode("hurt", 3); say(pick("איייי! כואב לי! 😭", "אאוץ׳! הרגל! 🤕", "אוי אוי אוי..."), 2200); break;
            case "shake": shaken = -1; setMode("dizzy", 3.5f); say(pick("מישהו טלטל אותי! 😵‍💫", "הכל מסתובב! 🫨"), 2000); break;
            case "dizzy": setMode("dizzy", 3); say("אוי הראש שלי... 😵", 2000); break;
            case "scared": setMode("scared", 1.6f); say(pick("אההה! 😱", "בהלה!! מה זה היה?!"), 1800); break;
            case "love": setMode("love", 3); say(pick("אני אוהב אותך! 💙", "לבבות בשבילך 🥰"), 2200); break;
            case "sad": setMode("sad", 3); say(pick("אני קצת עצוב... 😢", "מישהו יכול לחבק אותי? 🥺"), 2200); break;
            case "sit": setMode("sit", 8); break;
            case "sleep": setMode("sleep", 9999); say("לילה טוב... 😴", 1500); break;
            case "stretch": setMode("stretch", 2.4f); say("אהההה... 🙆", 1400); break;
            case "walk": walkTo(rand(0, screenW - petW)); break;
            default: break;
        }
    }

    int petX() { return Math.round(x); }
    int petY() { return Math.round(y); }
    String mode() { return mode; }
    int screenWidth() { return screenW; }
    int screenHeight() { return screenH; }

    // ------------------------------------------------------------------ helpers
    private float rand(float a, float b) { return a + rnd.nextFloat() * (b - a); }
    private static float clamp(float v, float a, float b) { return Math.max(a, Math.min(b, v)); }
    private String pick(String... a) { return a[rnd.nextInt(a.length)]; }
}
