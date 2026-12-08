package com.ciphertool.service;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.FileTime;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 把上游返回的 base64 图片落成服务端文件，并返回可长期回放的 URL。
 *
 * <p>历史记录只保存 {@code /api/images/generated/<name>} 这样的小 URL，不再把
 * 3–5MB 的 data URL 写进 localStorage；浏览器关页、重进、换设备都能重新加载原图。</p>
 */
@Slf4j
@Service
public class GeneratedImageStore {

    private static final Pattern DATA_URL_PATTERN =
            Pattern.compile("^data:(image/[A-Za-z0-9.+-]+);base64,(.+)$", Pattern.DOTALL);
    private static final Pattern SAFE_NAME_PATTERN =
            Pattern.compile("^[A-Za-z0-9_-]{1,160}\\.(png|jpg|jpeg|webp|gif)$");
    private static final int MAX_IMAGE_BYTES = 25 * 1024 * 1024;
    private static final long CLEANUP_INTERVAL_HOURS = 24;

    private final Path dir;
    private final int retentionDays;
    private final int maxFiles;
    private final ScheduledExecutorService cleaner = Executors.newSingleThreadScheduledExecutor(runnable -> {
        Thread thread = new Thread(runnable, "generated-image-cleaner");
        thread.setDaemon(true);
        return thread;
    });

    public GeneratedImageStore(
            @Value("${image.storage-dir:generated-images}") String storageDir,
            @Value("${image.storage-retention-days:365}") int retentionDays,
            @Value("${image.storage-max-files:4000}") int maxFiles) {
        String configured = storageDir == null || storageDir.isBlank() ? "generated-images" : storageDir.trim();
        this.dir = Path.of(configured).toAbsolutePath().normalize();
        this.retentionDays = Math.max(1, retentionDays);
        this.maxFiles = Math.max(100, maxFiles);
    }

    @PostConstruct
    public void init() {
        try {
            Files.createDirectories(dir);
        } catch (IOException e) {
            log.error("Failed to create generated image directory {}", dir, e);
        }
        cleaner.scheduleWithFixedDelay(this::cleanupQuietly, 5, CLEANUP_INTERVAL_HOURS * 60, TimeUnit.MINUTES);
        log.info("Generated image store ready: dir={}, retentionDays={}, maxFiles={}", dir, retentionDays, maxFiles);
    }

    @PreDestroy
    public void shutdown() {
        cleaner.shutdownNow();
    }

    /**
     * 把 data URL 写成文件并返回可回放的 URL；已经是 URL/路径或无法解析时原样返回。
     */
    public String store(String url, String mimeType) {
        if (url == null || url.isBlank() || !url.startsWith("data:")) {
            return url;
        }
        Matcher matcher = DATA_URL_PATTERN.matcher(url);
        if (!matcher.matches()) {
            return url;
        }
        String dataMime = matcher.group(1);
        try {
            String compact = matcher.group(2).replaceAll("\\s+", "");
            byte[] bytes = Base64.getDecoder().decode(compact);
            if (bytes.length == 0 || bytes.length > MAX_IMAGE_BYTES) {
                log.warn("Generated image size out of range: {} bytes", bytes.length);
                return url;
            }
            String resolvedMime = normalizeMime(mimeType, dataMime);
            return publicUrl(write(bytes, resolvedMime));
        } catch (IllegalArgumentException e) {
            log.warn("Generated image data URL is not valid base64", e);
            return url;
        } catch (IOException e) {
            log.warn("Failed to store generated image file", e);
            return url;
        }
    }

    /**
     * 解析安全文件名对应的本地文件；不存在或越界时返回 null。
     */
    public Path resolve(String name) {
        if (name == null || name.isBlank() || !SAFE_NAME_PATTERN.matcher(name).matches()) {
            return null;
        }
        Path file = dir.resolve(name).normalize();
        if (!file.startsWith(dir) || !Files.isRegularFile(file)) {
            return null;
        }
        return file;
    }

    public String publicUrl(String name) {
        return "/api/images/generated/" + name;
    }

    public String mimeType(String name) {
        String lower = name == null ? "" : name.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".gif")) return "image/gif";
        return "image/png";
    }

    private String write(byte[] bytes, String mimeType) throws IOException {
        Files.createDirectories(dir);
        String name = "img_" + UUID.randomUUID().toString().replace("-", "") + extensionFor(mimeType);
        Path file = dir.resolve(name);
        Files.write(file, bytes, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE);
        return name;
    }

    private String normalizeMime(String requested, String dataMime) {
        String value = requested == null ? "" : requested.trim().toLowerCase(Locale.ROOT);
        if (!value.startsWith("image/")) {
            value = dataMime == null ? "" : dataMime.trim().toLowerCase(Locale.ROOT);
        }
        if (!value.startsWith("image/")) {
            value = "image/png";
        }
        return value;
    }

    private String extensionFor(String mimeType) {
        return switch (mimeType) {
            case "image/jpeg", "image/jpg" -> ".jpg";
            case "image/webp" -> ".webp";
            case "image/gif" -> ".gif";
            default -> ".png";
        };
    }

    private void cleanupQuietly() {
        try {
            cleanup();
        } catch (Exception e) {
            log.warn("Generated image cleanup failed", e);
        }
    }

    /**
     * 按保留天数和最大文件数清理；被历史记录引用的近期图片不会受影响。
     */
    public void cleanup() throws IOException {
        if (!Files.isDirectory(dir)) return;
        long cutoff = System.currentTimeMillis() - TimeUnit.DAYS.toMillis(retentionDays);
        List<Path> files = new ArrayList<>();
        try (DirectoryStream<Path> stream = Files.newDirectoryStream(dir)) {
            for (Path path : stream) {
                if (!Files.isRegularFile(path)) continue;
                FileTime modified = Files.getLastModifiedTime(path);
                if (modified.toMillis() < cutoff) {
                    Files.deleteIfExists(path);
                } else {
                    files.add(path);
                }
            }
        }
        if (files.size() <= maxFiles) return;
        files.sort(Comparator.comparingLong(this::modifiedMillis));
        int remove = files.size() - maxFiles;
        for (int index = 0; index < remove && index < files.size(); index += 1) {
            Files.deleteIfExists(files.get(index));
        }
    }

    private long modifiedMillis(Path file) {
        try {
            return Files.getLastModifiedTime(file).toMillis();
        } catch (IOException e) {
            return Long.MAX_VALUE;
        }
    }
}
