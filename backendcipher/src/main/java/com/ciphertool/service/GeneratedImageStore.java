package com.ciphertool.service;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageOutputStream;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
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
    private static final String PREVIEW_DIR_NAME = "previews";
    /** 预览图长边上限：手机上放大也够看，体积通常只有原图的 1/10。 */
    private static final int PREVIEW_MAX_SIDE = 1600;
    private static final float PREVIEW_JPEG_QUALITY = 0.82f;
    /** 「显示原图」用的全分辨率 JPEG 质量：4K 生成图约 1.3MB，比原始 PNG 小约 7 倍。 */
    private static final float FULL_JPEG_QUALITY = 0.90f;
    /** 原始文件不超过该大小时，「显示原图」直接返回原文件，不再转码。 */
    private static final long FULL_JPEG_MIN_BYTES = 1_800_000L;

    private final Path dir;
    private final Path previewDir;
    private final int retentionDays;
    private final int maxFiles;
    private final Object previewLock = new Object();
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
        this.previewDir = this.dir.resolve(PREVIEW_DIR_NAME);
        this.retentionDays = Math.max(1, retentionDays);
        this.maxFiles = Math.max(100, maxFiles);
    }

    @PostConstruct
    public void init() {
        try {
            Files.createDirectories(dir);
            Files.createDirectories(previewDir);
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

    /**
     * 返回原图对应的压缩预览文件；不存在时按需生成并缓存。
     *
     * <p>预览是长边不超过 {@value #PREVIEW_MAX_SIDE}px 的 JPEG，体积通常几百 KB，
     * 聊天区和大图预览默认加载它；用户点「显示原图」后才请求原文件。
     * 无法解析的格式（例如 webp）直接回原图，保证功能可用。</p>
     */
    public Path preview(String name) {
        Path original = resolve(name);
        if (original == null) {
            return null;
        }
        Path target = previewPath(name);
        if (isUsableFile(target)) {
            return target;
        }
        synchronized (previewLock) {
            if (isUsableFile(target)) {
                return target;
            }
            try {
                Path generated = renderPreview(original, target);
                return generated == null ? original : generated;
            } catch (Exception e) {
                log.warn("Failed to build preview for {}", name, e);
                return original;
            }
        }
    }

    /**
     * 返回「显示原图」用的全分辨率图像。
     *
     * <p>原始生成图多为 2160×3840 的 PNG（约 9MB），手机点「显示原图」要下载很久。
     * 超过 {@value #FULL_JPEG_MIN_BYTES} 字节的图片按需转成全分辨率高质量 JPEG 并缓存，
     * 小图或无法解码的格式直接回原始文件，保证功能可用。</p>
     */
    public Path full(String name) {
        Path original = resolve(name);
        if (original == null) {
            return null;
        }
        try {
            if (Files.size(original) <= FULL_JPEG_MIN_BYTES) {
                return original;
            }
        } catch (IOException e) {
            return original;
        }
        Path target = fullPath(name);
        if (isUsableFile(target)) {
            return target;
        }
        synchronized (previewLock) {
            if (isUsableFile(target)) {
                return target;
            }
            try {
                Path generated = renderJpeg(original, target, 0, FULL_JPEG_QUALITY);
                return generated == null ? original : generated;
            } catch (Exception e) {
                log.warn("Failed to build full image for {}", name, e);
                return original;
            }
        }
    }

    private Path previewPath(String name) {
        Path path = previewDir.resolve(name + ".jpg").normalize();
        return path.startsWith(previewDir) ? path : null;
    }

    private Path fullPath(String name) {
        Path path = previewDir.resolve(name + ".full.jpg").normalize();
        return path.startsWith(previewDir) ? path : null;
    }

    private boolean isUsableFile(Path path) {
        try {
            return path != null && Files.isRegularFile(path) && Files.size(path) > 0;
        } catch (IOException e) {
            return false;
        }
    }

    private Path renderPreview(Path original, Path target) throws IOException {
        return renderJpeg(original, target, PREVIEW_MAX_SIDE, PREVIEW_JPEG_QUALITY);
    }

    private Path renderJpeg(Path original, Path target, int maxSide, float quality) throws IOException {
        if (target == null) return null;
        BufferedImage source;
        try {
            source = ImageIO.read(original.toFile());
        } catch (IOException e) {
            log.warn("Cannot decode image for preview: {}", original.getFileName(), e);
            return null;
        }
        if (source == null) return null;
        int width = source.getWidth();
        int height = source.getHeight();
        if (width <= 0 || height <= 0) return null;
        double scale = maxSide > 0
                ? Math.min(1.0d, (double) maxSide / Math.max(width, height))
                : 1.0d;
        int targetWidth = Math.max(1, (int) Math.round(width * scale));
        int targetHeight = Math.max(1, (int) Math.round(height * scale));
        BufferedImage canvas = new BufferedImage(targetWidth, targetHeight, BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = canvas.createGraphics();
        try {
            graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            graphics.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
            graphics.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            // JPEG 没有透明通道：透明区域铺白，避免变成黑块。
            graphics.setColor(Color.WHITE);
            graphics.fillRect(0, 0, targetWidth, targetHeight);
            graphics.drawImage(source, 0, 0, targetWidth, targetHeight, null);
        } finally {
            graphics.dispose();
        }
        Files.createDirectories(previewDir);
        Path temp = Files.createTempFile(previewDir, "preview-", ".jpg");
        try {
            if (!writeJpeg(canvas, temp, quality)) {
                return null;
            }
            try {
                Files.move(temp, target, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } catch (AtomicMoveNotSupportedException e) {
                Files.move(temp, target, StandardCopyOption.REPLACE_EXISTING);
            }
            return target;
        } finally {
            Files.deleteIfExists(temp);
        }
    }

    private boolean writeJpeg(BufferedImage image, Path target, float quality) throws IOException {
        ImageWriter writer = ImageIO.getImageWritersByFormatName("jpeg").next();
        try (ImageOutputStream output = ImageIO.createImageOutputStream(target.toFile())) {
            writer.setOutput(output);
            ImageWriteParam param = writer.getDefaultWriteParam();
            if (param.canWriteCompressed()) {
                param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
                param.setCompressionQuality(quality);
            }
            writer.write(null, new IIOImage(image, null, null), param);
        } finally {
            writer.dispose();
        }
        return isUsableFile(target);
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
                    deleteImageAndPreview(path);
                } else {
                    files.add(path);
                }
            }
        }
        if (files.size() <= maxFiles) return;
        files.sort(Comparator.comparingLong(this::modifiedMillis));
        int remove = files.size() - maxFiles;
        for (int index = 0; index < remove && index < files.size(); index += 1) {
            deleteImageAndPreview(files.get(index));
        }
        cleanupOrphanPreviews(cutoff);
    }

    private void cleanupOrphanPreviews(long cutoff) {
        if (!Files.isDirectory(previewDir)) return;
        try (DirectoryStream<Path> stream = Files.newDirectoryStream(previewDir)) {
            for (Path path : stream) {
                if (Files.isRegularFile(path)) {
                    String previewName = path.getFileName().toString();
                    String originalName = previewName.endsWith(".full.jpg")
                            ? previewName.substring(0, previewName.length() - ".full.jpg".length())
                            : (previewName.endsWith(".jpg")
                                    ? previewName.substring(0, previewName.length() - 4)
                                    : previewName);
                    Path original = dir.resolve(originalName);
                    boolean expired = modifiedMillis(path) < cutoff;
                    if (!Files.isRegularFile(original) || expired) {
                        Files.deleteIfExists(path);
                    }
                }
            }
        } catch (IOException e) {
            log.warn("Failed to clean preview cache", e);
        }
    }

    private void deleteImageAndPreview(Path file) throws IOException {
        Files.deleteIfExists(file);
        String name = file.getFileName().toString();
        Path preview = previewPath(name);
        if (preview != null) {
            Files.deleteIfExists(preview);
        }
        Path full = fullPath(name);
        if (full != null) {
            Files.deleteIfExists(full);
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
