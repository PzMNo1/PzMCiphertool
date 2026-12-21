package com.paomian.webrtc.remote;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Point;
import android.graphics.Rect;
import android.media.projection.MediaProjection;
import android.os.Build;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.DisplayMetrics;
import android.util.Log;
import android.view.WindowManager;

import org.json.JSONArray;
import org.json.JSONObject;
import org.webrtc.DataChannel;
import org.webrtc.DefaultVideoDecoderFactory;
import org.webrtc.DefaultVideoEncoderFactory;
import org.webrtc.EglBase;
import org.webrtc.IceCandidate;
import org.webrtc.MediaConstraints;
import org.webrtc.MediaStream;
import org.webrtc.PeerConnection;
import org.webrtc.PeerConnectionFactory;
import org.webrtc.RtpParameters;
import org.webrtc.RtpSender;
import org.webrtc.ScreenCapturerAndroid;
import org.webrtc.SdpObserver;
import org.webrtc.SessionDescription;
import org.webrtc.SurfaceTextureHelper;
import org.webrtc.VideoSource;
import org.webrtc.VideoTrack;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.TimeUnit;

import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;

/**
 * Foreground service that captures the screen with MediaProjection, publishes
 * it over WebRTC (P2P, with self-hosted TURN fallback) to the web controller,
 * and injects incoming touch/key/text commands through ControlAccessibilityService.
 */
public class RemoteService extends Service {
    public static final String ACTION_START = "com.paomian.webrtc.remote.action.START";
    public static final String EXTRA_RESULT_CODE = "resultCode";
    public static final String EXTRA_RESULT_DATA = "resultData";
    public static final String EXTRA_SERVER = "server";
    public static final String EXTRA_TOKEN = "token";
    public static final String EXTRA_DEVICE = "device";

    private static final String TAG = "RemotePhone";
    private static final String CHANNEL_ID = "remote";
    private static final int NOTIF_ID = 1001;
    private static final int MAX_LOG_LINES = 40;
    private static final int TARGET_BITRATE_BPS = 3_000_000;
    private static final int TARGET_FPS = 20;
    private static final int MAX_VIDEO_DIM = 1440;

    private static volatile String statusText = "未启动";
    private static volatile boolean running = false;
    private static volatile boolean webrtcInitialized = false;
    private static final List<String> logLines = Collections.synchronizedList(new ArrayList<>());

    private HandlerThread signalThread;
    private Handler signalHandler;
    private Handler mainHandler;
    private OkHttpClient httpClient;
    private WebSocket webSocket;

    private PeerConnectionFactory factory;
    private EglBase eglBase;
    private SurfaceTextureHelper surfaceTextureHelper;
    private ScreenCapturerAndroid screenCapturer;
    private VideoSource videoSource;
    private VideoTrack videoTrack;
    private PeerConnection peerConnection;
    private DataChannel dataChannel;
    private RtpSender videoSender;

    private final List<PeerConnection.IceServer> iceServers = new ArrayList<>();
    private final List<IceCandidate> pendingRemoteIce = new ArrayList<>();
    private boolean remoteDescriptionSet = false;
    private boolean controllerJoined = false;
    private int generation = 0;

    private String serverUrl;
    private String token;
    private String deviceName;
    private int projectionResultCode;
    private Intent projectionData;

    private PowerManager.WakeLock screenLock;
    private PowerManager.WakeLock partialLock;

    private final List<float[]> currentStroke = new ArrayList<>();
    private long strokeDownAt = 0;

    /* ------------------------------------------------------------------ */
    /* static state for the activity                                        */
    /* ------------------------------------------------------------------ */

    public static String getStatus() {
        return statusText;
    }

    public static boolean isRunning() {
        return running;
    }

    public static List<String> getLogLines() {
        synchronized (logLines) {
            return new ArrayList<>(logLines);
        }
    }

    static void onAccessibilityChanged(boolean ready) {
        log(ready ? "无障碍服务已连接" : "无障碍服务已断开");
    }

    private static void log(String msg) {
        String line = new SimpleDateFormat("HH:mm:ss", Locale.getDefault()).format(new Date()) + " " + msg;
        Log.i(TAG, msg);
        synchronized (logLines) {
            logLines.add(line);
            while (logLines.size() > MAX_LOG_LINES) logLines.remove(0);
        }
    }

    /* ------------------------------------------------------------------ */
    /* lifecycle                                                            */
    /* ------------------------------------------------------------------ */

    @SuppressWarnings("deprecation")
    @Override
    public void onCreate() {
        super.onCreate();
        mainHandler = new Handler(Looper.getMainLooper());
        signalThread = new HandlerThread("webrtc-signal");
        signalThread.start();
        signalHandler = new Handler(signalThread.getLooper());
        httpClient = new OkHttpClient.Builder()
                .pingInterval(20, TimeUnit.SECONDS)
                .connectTimeout(10, TimeUnit.SECONDS)
                .readTimeout(0, TimeUnit.MILLISECONDS)
                .build();
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            screenLock = pm.newWakeLock(
                    PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP, "remote:screen");
            screenLock.setReferenceCounted(false);
            partialLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "remote:cpu");
            partialLock.setReferenceCounted(false);
        }
        createChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || !ACTION_START.equals(intent.getAction())) {
            if (!running) stopSelf();
            return START_NOT_STICKY;
        }
        int resultCode = intent.getIntExtra(EXTRA_RESULT_CODE, 0);
        Intent data = intent.getParcelableExtra(EXTRA_RESULT_DATA);
        String server = intent.getStringExtra(EXTRA_SERVER);
        String tok = intent.getStringExtra(EXTRA_TOKEN);
        String dev = intent.getStringExtra(EXTRA_DEVICE);
        if (data == null) {
            log("缺少屏幕捕获授权数据，无法启动");
            stopSelf();
            return START_NOT_STICKY;
        }
        // On Android 14+ the mediaProjection FGS must be running before
        // MediaProjectionManager.getMediaProjection() is invoked by the capturer.
        startForegroundCompat("正在启动远控…");
        running = true;
        if (partialLock != null && !partialLock.isHeld()) partialLock.acquire();
        final int gen = ++generation;
        signalHandler.post(() -> startSession(gen, resultCode, data, server, tok, dev));
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        generation++;
        if (signalHandler != null) {
            signalHandler.post(this::cleanupSession);
        }
        if (signalThread != null) signalThread.quitSafely();
        if (partialLock != null && partialLock.isHeld()) partialLock.release();
        releaseScreenLock();
        stopForeground(true);
        statusText = "已停止";
        log("远控已停止");
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    /* ------------------------------------------------------------------ */
    /* session setup                                                        */
    /* ------------------------------------------------------------------ */

    private void startSession(int gen, int resultCode, Intent data, String server, String tok, String dev) {
        if (gen != generation) return;
        cleanupSession();
        this.projectionResultCode = resultCode;
        this.projectionData = data;
        this.serverUrl = server == null ? "" : server.trim();
        this.token = tok == null ? "" : tok.trim();
        this.deviceName = (dev == null || dev.trim().isEmpty()) ? Build.MODEL : dev.trim();
        setStatus("正在初始化 WebRTC…");
        try {
            initWebRtc();
        } catch (Throwable t) {
            log("WebRTC 初始化失败: " + t);
            setStatus("初始化失败: " + t.getMessage());
            return;
        }
        setStatus("正在连接信令服务器…");
        connectSignaling(gen);
    }

    private void initWebRtc() {
        if (!webrtcInitialized) {
            PeerConnectionFactory.initialize(
                    PeerConnectionFactory.InitializationOptions.builder(getApplicationContext())
                            .setEnableInternalTracer(false)
                            .createInitializationOptions());
            webrtcInitialized = true;
        }
        eglBase = EglBase.create();
        DefaultVideoEncoderFactory encoderFactory =
                new DefaultVideoEncoderFactory(eglBase.getEglBaseContext(), true, true);
        DefaultVideoDecoderFactory decoderFactory =
                new DefaultVideoDecoderFactory(eglBase.getEglBaseContext());
        factory = PeerConnectionFactory.builder()
                .setVideoEncoderFactory(encoderFactory)
                .setVideoDecoderFactory(decoderFactory)
                .createPeerConnectionFactory();

        surfaceTextureHelper = SurfaceTextureHelper.create("ScreenCapture", eglBase.getEglBaseContext());
        screenCapturer = new ScreenCapturerAndroid(projectionData, new MediaProjection.Callback() {
            @Override
            public void onStop() {
                log("屏幕捕获已被系统停止");
                mainHandler.post(() -> {
                    if (running) {
                        setStatus("屏幕捕获已停止");
                        stopSelf();
                    }
                });
            }
        });
        videoSource = factory.createVideoSource(screenCapturer.isScreencast());
        screenCapturer.initialize(surfaceTextureHelper, getApplicationContext(), videoSource.getCapturerObserver());
        videoTrack = factory.createVideoTrack("screen0", videoSource);

        Point size = realScreenSize();
        float scale = Math.min(1f, (float) MAX_VIDEO_DIM / Math.max(size.x, size.y));
        int tw = Math.max(2, Math.round(size.x * scale / 2f) * 2);
        int th = Math.max(2, Math.round(size.y * scale / 2f) * 2);
        videoSource.adaptOutputFormat(tw, th, TARGET_FPS);
        screenCapturer.startCapture(size.x, size.y, 30);
        log("屏幕采集已启动：" + size.x + "x" + size.y + " → " + tw + "x" + th + " @" + TARGET_FPS + "fps");
    }

    private void cleanupSession() {
        WebSocket ws = webSocket;
        webSocket = null;
        if (ws != null) {
            try {
                ws.close(1000, "session end");
            } catch (Exception ignored) {
            }
        }
        controllerJoined = false;
        closePeerConnection();
        if (screenCapturer != null) {
            try {
                screenCapturer.stopCapture();
            } catch (Exception ignored) {
            }
            try {
                screenCapturer.dispose();
            } catch (Exception ignored) {
            }
            screenCapturer = null;
        }
        if (videoTrack != null) {
            try {
                videoTrack.dispose();
            } catch (Exception ignored) {
            }
            videoTrack = null;
        }
        if (videoSource != null) {
            try {
                videoSource.dispose();
            } catch (Exception ignored) {
            }
            videoSource = null;
        }
        if (surfaceTextureHelper != null) {
            try {
                surfaceTextureHelper.dispose();
            } catch (Exception ignored) {
            }
            surfaceTextureHelper = null;
        }
        if (factory != null) {
            try {
                factory.dispose();
            } catch (Exception ignored) {
            }
            factory = null;
        }
        if (eglBase != null) {
            try {
                eglBase.release();
            } catch (Exception ignored) {
            }
            eglBase = null;
        }
        iceServers.clear();
        pendingRemoteIce.clear();
        remoteDescriptionSet = false;
        currentStroke.clear();
        releaseScreenLock();
    }

    @SuppressWarnings("deprecation")
    private Point realScreenSize() {
        WindowManager wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
        if (Build.VERSION.SDK_INT >= 30) {
            Rect r = wm.getMaximumWindowMetrics().getBounds();
            return new Point(r.width(), r.height());
        }
        DisplayMetrics dm = new DisplayMetrics();
        wm.getDefaultDisplay().getRealMetrics(dm);
        return new Point(dm.widthPixels, dm.heightPixels);
    }

    /* ------------------------------------------------------------------ */
    /* signaling (OkHttp WebSocket)                                         */
    /* ------------------------------------------------------------------ */

    private void connectSignaling(final int gen) {
        if (gen != generation) return;
        String wsUrl = Prefs.toWsUrl(serverUrl);
        log("连接信令：" + wsUrl);
        Request request;
        try {
            request = new Request.Builder().url(wsUrl).build();
        } catch (Exception e) {
            log("信令地址无效: " + e.getMessage());
            setStatus("信令地址无效，请检查服务器地址");
            return;
        }
        webSocket = httpClient.newWebSocket(request, new WebSocketListener() {
            @Override
            public void onOpen(WebSocket ws, Response response) {
                signalHandler.post(() -> {
                    if (gen != generation) return;
                    log("信令 WebSocket 已连接");
                    ws.send(authMessage());
                });
            }

            @Override
            public void onMessage(WebSocket ws, String text) {
                signalHandler.post(() -> {
                    if (gen == generation) handleSignalingMessage(text);
                });
            }

            @Override
            public void onClosing(WebSocket ws, int code, String reason) {
                try {
                    ws.close(1000, null);
                } catch (Exception ignored) {
                }
            }

            @Override
            public void onClosed(WebSocket ws, int code, String reason) {
                signalHandler.post(() -> {
                    if (gen != generation) return;
                    log("信令连接已关闭 code=" + code);
                    handleSignalingLost(gen, "信令已断开，3 秒后重连…", 3000);
                });
            }

            @Override
            public void onFailure(WebSocket ws, Throwable t, Response response) {
                signalHandler.post(() -> {
                    if (gen != generation) return;
                    log("信令连接失败: " + (t == null ? "unknown" : t.getMessage()));
                    handleSignalingLost(gen, "信令连接失败，5 秒后重试…", 5000);
                });
            }
        });
    }

    private void handleSignalingLost(final int gen, String message, long delayMs) {
        closePeerConnection();
        controllerJoined = false;
        releaseScreenLock();
        setStatus(message);
        signalHandler.postDelayed(() -> {
            if (gen == generation) connectSignaling(gen);
        }, delayMs);
    }

    private String authMessage() {
        try {
            JSONObject o = new JSONObject();
            o.put("type", "auth");
            o.put("role", "phone");
            o.put("token", token);
            return o.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    private String infoMessage() {
        try {
            Point size = realScreenSize();
            JSONObject dev = new JSONObject();
            dev.put("name", deviceName + " · " + Build.MANUFACTURER + " " + Build.MODEL);
            dev.put("w", size.x);
            dev.put("h", size.y);
            dev.put("rot", 0);
            dev.put("app", "remote-phone/1.0");
            JSONObject o = new JSONObject();
            o.put("type", "info");
            o.put("device", dev);
            return o.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    private void handleSignalingMessage(String text) {
        JSONObject msg;
        try {
            msg = new JSONObject(text);
        } catch (Exception e) {
            return;
        }
        String type = msg.optString("type");
        switch (type) {
            case "welcome": {
                parseIceServers(msg.optJSONArray("iceServers"));
                sendWs(infoMessage());
                JSONObject peers = msg.optJSONObject("peers");
                boolean webOnline = peers != null && peers.optBoolean("web");
                setStatus(webOnline ? "信令已连接，等待控制端协商…" : "信令已连接，等待控制端打开页面…");
                break;
            }
            case "controller-joined":
                controllerJoined = true;
                acquireScreenLock();
                setStatus("控制端已接入，正在建立直连…");
                createOffer();
                break;
            case "controller-left":
                controllerJoined = false;
                releaseScreenLock();
                closePeerConnection();
                setStatus("控制端已断开，等待重新连接…");
                break;
            case "request-offer":
                if (controllerJoined) createOffer();
                break;
            case "signal": {
                JSONObject data = msg.optJSONObject("data");
                if (data == null) break;
                String st = data.optString("type");
                if ("answer".equals(st)) {
                    handleAnswer(data.optString("sdp"));
                } else if ("ice".equals(st)) {
                    JSONObject c = data.optJSONObject("candidate");
                    if (c != null) {
                        String cand = c.optString("candidate");
                        if (cand != null && !cand.isEmpty()) {
                            addRemoteIce(new IceCandidate(
                                    c.optString("sdpMid", "0"),
                                    c.optInt("sdpMLineIndex", 0),
                                    cand));
                        }
                    }
                }
                break;
            }
            case "error": {
                String code = msg.optString("code");
                log("信令错误: " + code + " " + msg.optString("message"));
                if ("unauthorized".equals(code)) {
                    setStatus("访问码不正确，请检查设置");
                }
                break;
            }
            default:
                break;
        }
    }

    private void parseIceServers(JSONArray arr) {
        iceServers.clear();
        if (arr == null) return;
        for (int i = 0; i < arr.length(); i++) {
            JSONObject o = arr.optJSONObject(i);
            if (o == null) continue;
            List<String> urls = new ArrayList<>();
            JSONArray ua = o.optJSONArray("urls");
            if (ua != null) {
                for (int j = 0; j < ua.length(); j++) {
                    String u = ua.optString(j);
                    if (!u.isEmpty()) urls.add(u);
                }
            } else {
                String single = o.optString("urls", "");
                if (!single.isEmpty()) urls.add(single);
            }
            if (urls.isEmpty()) continue;
            PeerConnection.IceServer.Builder b = PeerConnection.IceServer.builder(urls);
            String username = o.optString("username", "");
            String credential = o.optString("credential", "");
            if (!username.isEmpty()) b.setUsername(username);
            if (!credential.isEmpty()) b.setPassword(credential);
            iceServers.add(b.createIceServer());
        }
        log("ICE 服务器 " + iceServers.size() + " 个");
    }

    private void sendWs(String text) {
        WebSocket ws = webSocket;
        if (ws != null) ws.send(text);
    }

    private void sendSignalSdp(String type, String sdp) {
        try {
            JSONObject data = new JSONObject();
            data.put("type", type);
            data.put("sdp", sdp);
            JSONObject o = new JSONObject();
            o.put("type", "signal");
            o.put("data", data);
            sendWs(o.toString());
        } catch (Exception e) {
            log("发送信令失败: " + e.getMessage());
        }
    }

    private void sendSignalIce(IceCandidate c) {
        try {
            JSONObject cand = new JSONObject();
            cand.put("candidate", c.sdp);
            cand.put("sdpMid", c.sdpMid);
            cand.put("sdpMLineIndex", c.sdpMLineIndex);
            JSONObject data = new JSONObject();
            data.put("type", "ice");
            data.put("candidate", cand);
            JSONObject o = new JSONObject();
            o.put("type", "signal");
            o.put("data", data);
            sendWs(o.toString());
        } catch (Exception e) {
            log("发送 ICE 失败: " + e.getMessage());
        }
    }

    /* ------------------------------------------------------------------ */
    /* WebRTC                                                               */
    /* ------------------------------------------------------------------ */

    private void handleAnswer(String sdp) {
        final PeerConnection pc = peerConnection;
        if (pc == null || sdp == null || sdp.isEmpty()) return;
        pc.setRemoteDescription(new SimpleSdpObserver() {
            @Override
            public void onSetSuccess() {
                signalHandler.post(() -> {
                    if (peerConnection != pc) return;
                    remoteDescriptionSet = true;
                    flushPendingIce();
                    setStatus("WebRTC 协商完成，等待媒体连接…");
                });
            }

            @Override
            public void onSetFailure(String err) {
                log("设置远端应答失败: " + err);
            }
        }, new SessionDescription(SessionDescription.Type.ANSWER, sdp));
    }

    private void addRemoteIce(IceCandidate candidate) {
        if (peerConnection == null) return;
        if (remoteDescriptionSet) {
            peerConnection.addIceCandidate(candidate);
        } else {
            pendingRemoteIce.add(candidate);
        }
    }

    private void flushPendingIce() {
        PeerConnection pc = peerConnection;
        if (pc == null) return;
        for (IceCandidate c : pendingRemoteIce) pc.addIceCandidate(c);
        pendingRemoteIce.clear();
    }

    private void createOffer() {
        if (factory == null || videoTrack == null) {
            log("WebRTC 尚未初始化完成");
            return;
        }
        closePeerConnection();
        remoteDescriptionSet = false;
        pendingRemoteIce.clear();

        PeerConnection.RTCConfiguration rc = new PeerConnection.RTCConfiguration(new ArrayList<>(iceServers));
        rc.sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN;
        rc.bundlePolicy = PeerConnection.BundlePolicy.MAXBUNDLE;
        rc.rtcpMuxPolicy = PeerConnection.RtcpMuxPolicy.REQUIRE;
        rc.continualGatheringPolicy = PeerConnection.ContinualGatheringPolicy.GATHER_CONTINUALLY;
        rc.enableCpuOveruseDetection = true;
        rc.suspendBelowMinBitrate = false;

        final PeerConnection[] holder = new PeerConnection[1];
        final PeerConnection pc = factory.createPeerConnection(rc, pcObserver(holder));
        if (pc == null) {
            log("创建 PeerConnection 失败");
            setStatus("创建 WebRTC 连接失败");
            return;
        }
        holder[0] = pc;
        peerConnection = pc;
        videoSender = pc.addTrack(videoTrack, Collections.singletonList("screen"));

        DataChannel.Init init = new DataChannel.Init();
        init.ordered = true;
        final DataChannel dc = pc.createDataChannel("control", init);
        dataChannel = dc;
        dc.registerObserver(new DataChannel.Observer() {
            @Override
            public void onBufferedAmountChange(long previousAmount) {
            }

            @Override
            public void onStateChange() {
                log("控制通道状态: " + dc.state());
            }

            @Override
            public void onMessage(DataChannel.Buffer buffer) {
                if (buffer == null || buffer.data == null) return;
                ByteBuffer data = buffer.data;
                byte[] bytes = new byte[data.remaining()];
                data.get(bytes);
                final String text = new String(bytes, StandardCharsets.UTF_8);
                mainHandler.post(() -> handleControl(text));
            }
        });

        pc.createOffer(new SimpleSdpObserver() {
            @Override
            public void onCreateSuccess(SessionDescription sdp) {
                signalHandler.post(() -> {
                    if (peerConnection != pc) return;
                    pc.setLocalDescription(new SimpleSdpObserver() {
                        @Override
                        public void onSetSuccess() {
                            signalHandler.post(() -> {
                                if (peerConnection != pc) return;
                                applySenderParams(pc);
                                SessionDescription local = pc.getLocalDescription();
                                if (local != null) sendSignalSdp("offer", local.description);
                                setStatus("已发送协商请求，等待画面通路…");
                            });
                        }

                        @Override
                        public void onSetFailure(String err) {
                            log("设置本地描述失败: " + err);
                        }
                    }, sdp);
                });
            }

            @Override
            public void onCreateFailure(String err) {
                log("创建 Offer 失败: " + err);
            }
        }, new MediaConstraints());
    }

    private void applySenderParams(PeerConnection pc) {
        RtpSender sender = videoSender;
        if (sender == null || pc == null) return;
        try {
            RtpParameters params = sender.getParameters();
            if (params.encodings == null || params.encodings.isEmpty()) {
                if (params.encodings == null) {
                    log("发送参数编码列表为空");
                    return;
                }
                params.encodings.add(new RtpParameters.Encoding("0", true, 1.0));
            }
            RtpParameters.Encoding enc = params.encodings.get(0);
            enc.maxBitrateBps = TARGET_BITRATE_BPS;
            enc.minBitrateBps = 150_000;
            enc.maxFramerate = TARGET_FPS;
            params.degradationPreference = RtpParameters.DegradationPreference.BALANCED;
            boolean ok = sender.setParameters(params);
            log("发送参数 maxBitrate=" + TARGET_BITRATE_BPS + " maxFps=" + TARGET_FPS + " -> " + ok);
        } catch (Exception e) {
            log("设置发送参数失败: " + e.getMessage());
        }
    }

    private PeerConnection.Observer pcObserver(final PeerConnection[] holder) {
        return new PeerConnection.Observer() {
            private boolean stale() {
                return holder[0] == null || peerConnection != holder[0];
            }

            @Override
            public void onSignalingChange(PeerConnection.SignalingState state) {
            }

            @Override
            public void onIceConnectionChange(PeerConnection.IceConnectionState state) {
                if (stale()) return;
                if (state == PeerConnection.IceConnectionState.FAILED
                        || state == PeerConnection.IceConnectionState.DISCONNECTED) {
                    log("ICE 状态: " + state);
                    signalHandler.post(() -> {
                        if (!stale() && controllerJoined) setStatus("连接中断，等待控制端重试…");
                    });
                }
            }

            @Override
            public void onIceConnectionReceivingChange(boolean receiving) {
            }

            @Override
            public void onIceGatheringChange(PeerConnection.IceGatheringState state) {
            }

            @Override
            public void onIceCandidate(IceCandidate candidate) {
                if (stale()) return;
                if (controllerJoined) sendSignalIce(candidate);
            }

            @Override
            public void onIceCandidatesRemoved(IceCandidate[] candidates) {
            }

            @Override
            public void onAddStream(MediaStream stream) {
            }

            @Override
            public void onRemoveStream(MediaStream stream) {
            }

            @Override
            public void onDataChannel(DataChannel channel) {
            }

            @Override
            public void onRenegotiationNeeded() {
            }

            @Override
            public void onConnectionChange(PeerConnection.PeerConnectionState state) {
                if (stale()) return;
                log("WebRTC 连接状态: " + state);
                if (state == PeerConnection.PeerConnectionState.CONNECTED) {
                    signalHandler.post(() -> {
                        if (stale()) return;
                        acquireScreenLock();
                        applySenderParams(peerConnection);
                        setStatus("远控已连接");
                    });
                } else if (state == PeerConnection.PeerConnectionState.FAILED
                        || state == PeerConnection.PeerConnectionState.DISCONNECTED) {
                    signalHandler.post(() -> {
                        if (!stale() && controllerJoined) setStatus("WebRTC 连接断开，等待控制端重试…");
                    });
                }
            }
        };
    }

    private void closePeerConnection() {
        DataChannel dc = dataChannel;
        dataChannel = null;
        if (dc != null) {
            try {
                dc.unregisterObserver();
                dc.close();
                dc.dispose();
            } catch (Exception ignored) {
            }
        }
        PeerConnection pc = peerConnection;
        peerConnection = null;
        videoSender = null;
        remoteDescriptionSet = false;
        pendingRemoteIce.clear();
        if (pc != null) {
            try {
                pc.close();
                pc.dispose();
            } catch (Exception ignored) {
            }
        }
    }

    /* ------------------------------------------------------------------ */
    /* control commands (main thread)                                       */
    /* ------------------------------------------------------------------ */

    private void handleControl(String raw) {
        try {
            JSONObject m = new JSONObject(raw);
            String t = m.optString("t");
            if ("touch".equals(t)) {
                String a = m.optString("a");
                float x = (float) m.optDouble("x", -1);
                float y = (float) m.optDouble("y", -1);
                if (x < 0 || y < 0) return;
                if ("down".equals(a)) {
                    currentStroke.clear();
                    currentStroke.add(new float[]{x, y});
                    strokeDownAt = SystemClock.uptimeMillis();
                } else if ("move".equals(a)) {
                    if (!currentStroke.isEmpty()) {
                        float[] last = currentStroke.get(currentStroke.size() - 1);
                        if (Math.hypot(x - last[0], y - last[1]) >= 0.003f) {
                            currentStroke.add(new float[]{x, y});
                        }
                    }
                } else if ("up".equals(a) || "cancel".equals(a)) {
                    if (!currentStroke.isEmpty()) {
                        float[] last = currentStroke.get(currentStroke.size() - 1);
                        if (Math.hypot(x - last[0], y - last[1]) >= 0.003f) {
                            currentStroke.add(new float[]{x, y});
                        }
                        long dur = Math.max(1, SystemClock.uptimeMillis() - strokeDownAt);
                        List<float[]> pts = new ArrayList<>(currentStroke);
                        currentStroke.clear();
                        ControlAccessibilityService svc = ControlAccessibilityService.get();
                        if (svc != null) {
                            svc.performTouch(pts, dur, "cancel".equals(a));
                        } else {
                            log("无障碍服务未开启，无法执行触控");
                        }
                    }
                }
            } else if ("key".equals(t)) {
                String key = m.optString("key");
                ControlAccessibilityService svc = ControlAccessibilityService.get();
                if (svc != null) {
                    boolean ok = svc.performKey(key);
                    log("按键 " + key + (ok ? "" : "（失败）"));
                } else {
                    log("无障碍服务未开启，无法执行按键 " + key);
                }
                if ("lock".equals(key)) releaseScreenLock();
            } else if ("wake".equals(t)) {
                wakeScreen();
                log("已发送唤醒");
            } else if ("text".equals(t)) {
                String text = m.optString("text", "");
                ControlAccessibilityService svc = ControlAccessibilityService.get();
                if (svc == null) {
                    log("无障碍服务未开启，无法输入文字");
                } else {
                    String err = svc.injectText(text);
                    if (err != null) log("输入文字失败: " + err);
                }
            }
        } catch (Exception e) {
            log("控制指令解析失败: " + e.getMessage());
        }
    }

    /* ------------------------------------------------------------------ */
    /* wake locks + notification                                            */
    /* ------------------------------------------------------------------ */

    private void acquireScreenLock() {
        if (screenLock == null) return;
        try {
            if (!screenLock.isHeld()) screenLock.acquire();
        } catch (Exception ignored) {
        }
    }

    private void releaseScreenLock() {
        if (screenLock == null) return;
        try {
            if (screenLock.isHeld()) screenLock.release();
        } catch (Exception ignored) {
        }
    }

    private void wakeScreen() {
        if (screenLock == null) return;
        try {
            if (screenLock.isHeld()) screenLock.release();
            screenLock.acquire(15000);
        } catch (Exception ignored) {
        }
    }

    private void createChannel() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm == null || Build.VERSION.SDK_INT < 26) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "远控前台服务", NotificationManager.IMPORTANCE_LOW);
        ch.setDescription("保持屏幕共享与远程控制连接");
        ch.setShowBadge(false);
        nm.createNotificationChannel(ch);
    }

    private Notification buildNotification(String text) {
        Intent i = new Intent(this, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) piFlags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pi = PendingIntent.getActivity(this, 0, i, piFlags);
        Notification.Builder b = new Notification.Builder(this, CHANNEL_ID);
        b.setSmallIcon(R.drawable.ic_stat_remote)
                .setContentTitle("手机远控运行中")
                .setContentText(text)
                .setContentIntent(pi)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setCategory(Notification.CATEGORY_SERVICE);
        return b.build();
    }

    private void startForegroundCompat(String text) {
        Notification n = buildNotification(text);
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
        } else {
            startForeground(NOTIF_ID, n);
        }
    }

    private void setStatus(String s) {
        statusText = s;
        log("状态: " + s);
        mainHandler.post(() -> updateNotification(s));
    }

    private void updateNotification(String text) {
        if (!running) return;
        try {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm != null) nm.notify(NOTIF_ID, buildNotification(text));
        } catch (Exception ignored) {
        }
    }

    private abstract static class SimpleSdpObserver implements SdpObserver {
        @Override
        public void onCreateSuccess(SessionDescription sessionDescription) {
        }

        @Override
        public void onSetSuccess() {
        }

        @Override
        public void onCreateFailure(String s) {
        }

        @Override
        public void onSetFailure(String s) {
        }
    }
}
