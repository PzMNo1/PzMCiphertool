package com.paomian.webrtc.remote;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.WindowManager;
import android.widget.EditText;
import android.widget.TextView;
import android.widget.Toast;

import java.util.List;

public class MainActivity extends Activity {
    private static final int REQ_PROJECTION = 1001;
    private static final int REQ_NOTIFICATIONS = 1002;

    private EditText etServer;
    private EditText etToken;
    private EditText etDevice;
    private TextView tvStatus;
    private TextView tvLog;
    private final Handler handler = new Handler(Looper.getMainLooper());

    private final Runnable statusTick = new Runnable() {
        @Override
        public void run() {
            refreshStatus();
            handler.postDelayed(this, 500);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Never block screenshots of our own screen if a ROM/theme sets it.
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
        setContentView(R.layout.activity_main);
        etServer = findViewById(R.id.etServer);
        etToken = findViewById(R.id.etToken);
        etDevice = findViewById(R.id.etDevice);
        tvStatus = findViewById(R.id.tvStatus);
        tvLog = findViewById(R.id.tvLog);

        etServer.setText(Prefs.server(this));
        etToken.setText(Prefs.token(this));
        etDevice.setText(Prefs.deviceName(this));

        findViewById(R.id.btnSave).setOnClickListener(v -> {
            savePrefs();
            toast("设置已保存");
        });
        findViewById(R.id.btnAccessibility).setOnClickListener(v -> {
            try {
                startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
            } catch (Exception e) {
                toast("无法打开无障碍设置：" + e.getMessage());
            }
        });
        findViewById(R.id.btnStart).setOnClickListener(v -> onStartClicked());
        findViewById(R.id.btnStop).setOnClickListener(v -> {
            stopService(new Intent(this, RemoteService.class));
            toast("已请求停止远控");
        });
        findViewById(R.id.btnCopyLog).setOnClickListener(v -> copyLog());
        refreshStatus();
    }

    @Override
    protected void onResume() {
        super.onResume();
        handler.removeCallbacks(statusTick);
        handler.post(statusTick);
    }

    @Override
    protected void onPause() {
        super.onPause();
        handler.removeCallbacks(statusTick);
    }

    private void savePrefs() {
        Prefs.save(this,
                etServer.getText().toString(),
                etToken.getText().toString(),
                etDevice.getText().toString());
    }

    private void onStartClicked() {
        savePrefs();
        if (etToken.getText().toString().trim().isEmpty()) {
            toast("请先填写访问码");
            return;
        }
        if (!isAccessibilityEnabled()) {
            toast("提示：无障碍服务未开启，只能看画面，不能点击/滑动/输入");
        }
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIFICATIONS);
            return;
        }
        requestProjection();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_NOTIFICATIONS) {
            // Proceed regardless of the notification permission result.
            requestProjection();
        }
    }

    private void requestProjection() {
        MediaProjectionManager mpm = (MediaProjectionManager) getSystemService(Context.MEDIA_PROJECTION_SERVICE);
        if (mpm == null) {
            toast("系统不支持屏幕捕获");
            return;
        }
        try {
            startActivityForResult(mpm.createScreenCaptureIntent(), REQ_PROJECTION);
        } catch (Exception e) {
            toast("无法打开屏幕捕获授权：" + e.getMessage());
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ_PROJECTION) return;
        if (resultCode != RESULT_OK || data == null) {
            toast("未授予屏幕捕获权限，已取消");
            return;
        }
        Intent svc = new Intent(this, RemoteService.class);
        svc.setAction(RemoteService.ACTION_START);
        svc.putExtra(RemoteService.EXTRA_RESULT_CODE, resultCode);
        svc.putExtra(RemoteService.EXTRA_RESULT_DATA, data);
        svc.putExtra(RemoteService.EXTRA_SERVER, etServer.getText().toString().trim());
        svc.putExtra(RemoteService.EXTRA_TOKEN, etToken.getText().toString().trim());
        svc.putExtra(RemoteService.EXTRA_DEVICE, etDevice.getText().toString().trim());
        if (Build.VERSION.SDK_INT >= 26) startForegroundService(svc);
        else startService(svc);
        toast("正在启动远控…");
    }

    private boolean isAccessibilityEnabled() {
        try {
            String enabled = Settings.Secure.getString(
                    getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
            if (enabled == null || enabled.isEmpty()) return false;
            ComponentName cn = new ComponentName(this, ControlAccessibilityService.class);
            String full = cn.flattenToString();
            String shortName = cn.flattenToShortString();
            for (String s : enabled.split(":")) {
                if (s.equalsIgnoreCase(full) || s.equalsIgnoreCase(shortName)) return true;
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    private String statusReport() {
        boolean a11y = ControlAccessibilityService.get() != null || isAccessibilityEnabled();
        String state = RemoteService.getStatus();
        return "状态：" + state
                + "\n无障碍服务：" + (a11y ? "已开启（可点击 / 滑动 / 输入）" : "未开启（只能看画面，不能操作）")
                + "\n当前时间：" + new java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale.getDefault()).format(new java.util.Date());
    }

    private String logReport() {
        List<String> lines = RemoteService.getLogLines();
        StringBuilder sb = new StringBuilder();
        if (lines.isEmpty()) {
            sb.append("（暂无）");
        } else {
            int start = Math.max(0, lines.size() - 30);
            for (int i = start; i < lines.size(); i++) {
                if (sb.length() > 0) sb.append('\n');
                sb.append(lines.get(i));
            }
        }
        return sb.toString();
    }

    private void copyLog() {
        String text = statusReport() + "\n--- 日志 ---\n" + logReport();
        try {
            ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm != null) {
                cm.setPrimaryClip(ClipData.newPlainText("remote-log", text));
                toast("状态和日志已复制，可直接粘贴到微信发送");
            }
        } catch (Exception e) {
            toast("复制失败：" + e.getMessage());
        }
    }

    private void refreshStatus() {
        tvStatus.setText(statusReport());
        tvLog.setText(logReport());
    }

    private void toast(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show();
    }
}
