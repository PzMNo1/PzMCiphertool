package com.paomian.webrtc.remote;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;

final class Prefs {
    private static final String NAME = "remote_prefs";
    private static final String KEY_SERVER = "server";
    private static final String KEY_TOKEN = "token";
    private static final String KEY_DEVICE = "device";

    private Prefs() {}

    private static SharedPreferences sp(Context context) {
        return context.getSharedPreferences(NAME, Context.MODE_PRIVATE);
    }

    static String server(Context context) {
        return sp(context).getString(KEY_SERVER, BuildConfig.DEFAULT_SERVER);
    }

    static String token(Context context) {
        return sp(context).getString(KEY_TOKEN, BuildConfig.DEFAULT_TOKEN);
    }

    static String deviceName(Context context) {
        return sp(context).getString(KEY_DEVICE, Build.MODEL);
    }

    static void save(Context context, String server, String token, String device) {
        sp(context).edit()
                .putString(KEY_SERVER, server == null ? "" : server.trim())
                .putString(KEY_TOKEN, token == null ? "" : token.trim())
                .putString(KEY_DEVICE, device == null ? "" : device.trim())
                .apply();
    }

    /**
     * Normalizes the control page URL (e.g. https://host/remote/) into the
     * signaling WebSocket URL (wss://host/remote/ws).
     */
    static String toWsUrl(String server) {
        String s = server == null ? "" : server.trim();
        if (s.isEmpty()) s = BuildConfig.DEFAULT_SERVER;
        if (s.startsWith("https://")) s = "wss://" + s.substring("https://".length());
        else if (s.startsWith("http://")) s = "ws://" + s.substring("http://".length());
        else if (!s.startsWith("ws://") && !s.startsWith("wss://")) s = "wss://" + s;
        while (s.endsWith("/")) s = s.substring(0, s.length() - 1);
        if (s.endsWith("/ws")) return s;
        return s + "/ws";
    }
}
