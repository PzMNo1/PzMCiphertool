package com.paomian.webrtc.remote;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Path;
import android.graphics.Point;
import android.graphics.Rect;
import android.os.Build;
import android.os.Bundle;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;

import java.util.ArrayDeque;
import java.util.List;

/**
 * Receives control commands from RemoteService and injects them into the
 * system through the AccessibilityService APIs (gestures, global actions and
 * text input). The user must explicitly enable this service in system settings.
 */
public class ControlAccessibilityService extends AccessibilityService {
    private static final String TAG = "RemotePhone";
    private static volatile ControlAccessibilityService instance;

    public static ControlAccessibilityService get() {
        return instance;
    }

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        instance = this;
        Log.i(TAG, "Accessibility service connected");
        RemoteService.onAccessibilityChanged(true);
    }

    @Override
    public boolean onUnbind(Intent intent) {
        instance = null;
        RemoteService.onAccessibilityChanged(false);
        return super.onUnbind(intent);
    }

    @Override
    public void onDestroy() {
        instance = null;
        RemoteService.onAccessibilityChanged(false);
        super.onDestroy();
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        // No event stream is needed; only on-demand injection.
    }

    @Override
    public void onInterrupt() {
    }

    public boolean performKey(String key) {
        if (key == null) return false;
        int action;
        switch (key) {
            case "back":
                action = GLOBAL_ACTION_BACK;
                break;
            case "home":
                action = GLOBAL_ACTION_HOME;
                break;
            case "recents":
                action = GLOBAL_ACTION_RECENTS;
                break;
            case "notifications":
                action = GLOBAL_ACTION_NOTIFICATIONS;
                break;
            case "quicksettings":
                action = GLOBAL_ACTION_QUICK_SETTINGS;
                break;
            case "power":
                action = GLOBAL_ACTION_POWER_DIALOG;
                break;
            case "split":
                action = GLOBAL_ACTION_TOGGLE_SPLIT_SCREEN;
                break;
            case "lock":
                if (Build.VERSION.SDK_INT >= 28) {
                    return performGlobalAction(GLOBAL_ACTION_LOCK_SCREEN);
                }
                return false;
            default:
                return false;
        }
        return performGlobalAction(action);
    }

    /**
     * Dispatches a touch gesture. Points are normalized [0,1] coordinates on the
     * current screen. A short single-point gesture becomes a tap / long press;
     * a multi-point gesture becomes a swipe / drag path.
     */
    public void performTouch(List<float[]> normalizedPoints, long durationMs, boolean cancelled) {
        if (cancelled || normalizedPoints == null || normalizedPoints.isEmpty()) return;
        Point size = realSize();
        int w = Math.max(1, size.x);
        int h = Math.max(1, size.y);

        float x0 = clamp(normalizedPoints.get(0)[0] * w, 0, w - 1);
        float y0 = clamp(normalizedPoints.get(0)[1] * h, 0, h - 1);
        float[] last = normalizedPoints.get(normalizedPoints.size() - 1);
        float xl = clamp(last[0] * w, 0, w - 1);
        float yl = clamp(last[1] * h, 0, h - 1);
        double distance = Math.hypot(xl - x0, yl - y0);

        Path path = new Path();
        path.moveTo(x0, y0);
        long duration;
        if (distance < Math.max(24.0, w * 0.02)) {
            // Tap or long-press: single point stroke with the press duration.
            duration = Math.max(1L, Math.min(durationMs, 700L));
        } else {
            for (int i = 1; i < normalizedPoints.size(); i++) {
                float[] p = normalizedPoints.get(i);
                path.lineTo(clamp(p[0] * w, 0, w - 1), clamp(p[1] * h, 0, h - 1));
            }
            duration = Math.max(60L, Math.min(durationMs, 4000L));
        }
        GestureDescription.StrokeDescription stroke =
                new GestureDescription.StrokeDescription(path, 0, duration);
        GestureDescription gesture = new GestureDescription.Builder().addStroke(stroke).build();
        boolean ok = dispatchGesture(gesture, new GestureResultCallback() {
            @Override
            public void onCompleted(GestureDescription gestureDescription) {
            }

            @Override
            public void onCancelled(GestureDescription gestureDescription) {
                Log.w(TAG, "gesture cancelled");
            }
        }, null);
        if (!ok) Log.w(TAG, "dispatchGesture rejected");
    }

    /**
     * Sets text on the focused editable field. Falls back to clipboard paste for
     * apps that ignore ACTION_SET_TEXT. Returns null on success or an error text.
     */
    public String injectText(String text) {
        if (text == null) return null;
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) return "无法获取当前窗口（请解锁手机后重试）";
        AccessibilityNodeInfo focus = root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
        AccessibilityNodeInfo target = focus != null && focus.isEditable() ? focus : findEditable(root);
        if (target == null) return "当前页面没有可输入文字的输入框";

        try {
            Bundle args = new Bundle();
            args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text);
            if (target.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)) return null;
        } catch (Exception e) {
            Log.w(TAG, "ACTION_SET_TEXT failed: " + e.getMessage());
        }

        try {
            ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm != null) {
                cm.setPrimaryClip(ClipData.newPlainText("remote", text));
                target.performAction(AccessibilityNodeInfo.ACTION_FOCUS);
                if (target.performAction(AccessibilityNodeInfo.ACTION_PASTE)) return null;
            }
        } catch (Exception e) {
            Log.w(TAG, "clipboard paste failed: " + e.getMessage());
        }
        return "目标输入框拒绝写入文字（可在手机上手动点一下输入框再试）";
    }

    private AccessibilityNodeInfo findEditable(AccessibilityNodeInfo root) {
        ArrayDeque<AccessibilityNodeInfo> queue = new ArrayDeque<>();
        queue.add(root);
        int visited = 0;
        while (!queue.isEmpty() && visited++ < 600) {
            AccessibilityNodeInfo n = queue.poll();
            if (n == null) continue;
            if (n.isEditable() && n.isVisibleToUser()) return n;
            for (int i = 0; i < n.getChildCount(); i++) {
                AccessibilityNodeInfo child = n.getChild(i);
                if (child != null) queue.add(child);
            }
        }
        return null;
    }

    @SuppressWarnings("deprecation")
    private Point realSize() {
        WindowManager wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
        if (Build.VERSION.SDK_INT >= 30) {
            Rect r = wm.getMaximumWindowMetrics().getBounds();
            return new Point(r.width(), r.height());
        }
        DisplayMetrics dm = new DisplayMetrics();
        wm.getDefaultDisplay().getRealMetrics(dm);
        return new Point(dm.widthPixels, dm.heightPixels);
    }

    private static float clamp(float v, float lo, float hi) {
        return Math.min(hi, Math.max(lo, v));
    }
}
