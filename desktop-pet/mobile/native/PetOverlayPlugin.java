package com.cloudpet.anani;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Lets the web app put the pet on the phone screen, over other apps
 * ("display over other apps" permission + a foreground service that draws it).
 */
@CapacitorPlugin(name = "PetOverlay")
public class PetOverlayPlugin extends Plugin {

    private final Handler main = new Handler(Looper.getMainLooper());

    @PluginMethod
    public void status(PluginCall call) {
        Context ctx = getContext();
        JSObject r = new JSObject();
        r.put("supported", true);
        r.put("granted", Settings.canDrawOverlays(ctx));
        PetOverlayService s = PetOverlayService.instance;
        r.put("running", s != null);
        if (s != null) {
            r.put("x", s.petX());
            r.put("y", s.petY());
            r.put("mode", s.mode());
            r.put("width", s.screenWidth());
            r.put("height", s.screenHeight());
        }
        call.resolve(r);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        Context ctx = getContext();
        if (Settings.canDrawOverlays(ctx)) {
            call.resolve();
            return;
        }
        Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + ctx.getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            ctx.startActivity(i);
        } catch (Exception e) {
            // some phones have no per-app page: open the general list
            Intent all = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION);
            all.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(all);
        }
        call.resolve();
    }

    @PluginMethod
    public void start(PluginCall call) {
        Context ctx = getContext();
        if (!Settings.canDrawOverlays(ctx)) {
            call.reject("No permission to display over other apps", "NO_PERMISSION");
            return;
        }
        String frames = call.getString("frames");
        if (frames != null) {
            try (FileOutputStream out = new FileOutputStream(new File(ctx.getFilesDir(), PetOverlayService.FRAMES_FILE))) {
                out.write(frames.getBytes(StandardCharsets.UTF_8));
            } catch (Exception e) {
                call.reject("Could not save the pet's pictures: " + e.getMessage());
                return;
            }
        }
        Intent i = new Intent(ctx, PetOverlayService.class);
        i.putExtra("scale", call.getFloat("scale", 2.5f));
        i.putExtra("name", call.getString("name", "ענני"));
        i.putExtra("reload", frames != null);
        try {
            ctx.startForegroundService(i);
        } catch (Exception e) {
            call.reject("Could not start: " + e.getMessage());
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Context ctx = getContext();
        ctx.stopService(new Intent(ctx, PetOverlayService.class));
        call.resolve();
    }

    @PluginMethod
    public void say(PluginCall call) {
        final String text = call.getString("text", "");
        final int ms = call.getInt("ms", 3000);
        main.post(() -> {
            PetOverlayService s = PetOverlayService.instance;
            if (s != null) s.say(text, ms);
        });
        call.resolve();
    }

    @PluginMethod
    public void setState(PluginCall call) {
        final String state = call.getString("state", "idle");
        main.post(() -> {
            PetOverlayService s = PetOverlayService.instance;
            if (s != null) s.setExternal(state);
        });
        call.resolve();
    }

    @PluginMethod
    public void perform(PluginCall call) {
        final String cmd = call.getString("cmd", "");
        main.post(() -> {
            PetOverlayService s = PetOverlayService.instance;
            if (s != null) s.perform(cmd);
        });
        call.resolve();
    }
}
