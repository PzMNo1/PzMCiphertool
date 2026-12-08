package com.pzmn.paomiantool;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;

import java.io.File;
import java.io.FileNotFoundException;
import java.util.Locale;

/**
 * 只读临时文件提供者：把 getCacheDir()/share/ 下的图片以 content:// 暴露给
 * 系统分享面板，接收方只拿到 Intent 授予的临时读权限。
 *
 * <p>不依赖 androidx.core 的 FileProvider，避免给这个 WebView 壳增加依赖。</p>
 */
public class SharedImageProvider extends ContentProvider {

    public static final String AUTHORITY_SUFFIX = ".sharedimages";
    private static final String SHARE_DIR = "share";

    private File shareDir;

    public static Uri uriFor(Context context, File file) {
        return new Uri.Builder()
                .scheme("content")
                .authority(context.getPackageName() + AUTHORITY_SUFFIX)
                .appendPath(file.getName())
                .build();
    }

    @Override
    public boolean onCreate() {
        Context context = getContext();
        shareDir = context == null ? null : new File(context.getCacheDir(), SHARE_DIR);
        return true;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (shareDir == null || !"r".equals(mode)) {
            throw new FileNotFoundException("只读分享");
        }
        String name = uri.getLastPathSegment();
        if (name == null || name.isEmpty() || name.contains("/") || name.contains("..")) {
            throw new FileNotFoundException("非法文件名");
        }
        File file = new File(shareDir, name);
        if (!file.isFile()) {
            throw new FileNotFoundException("文件不存在");
        }
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public String getType(Uri uri) {
        String name = uri == null || uri.getLastPathSegment() == null
                ? "" : uri.getLastPathSegment().toLowerCase(Locale.ROOT);
        if (name.endsWith(".png")) return "image/png";
        if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
        if (name.endsWith(".webp")) return "image/webp";
        if (name.endsWith(".gif")) return "image/gif";
        return "application/octet-stream";
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection,
                        String[] selectionArgs, String sortOrder) {
        return null;
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        return null;
    }

    @Override
    public int delete(Uri uri, String selection, String[] selectionArgs) {
        return 0;
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
        return 0;
    }
}
