package com.ciphertool.service;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.Random;

import static org.assertj.core.api.Assertions.assertThat;

class GeneratedImageStoreTest {

    @TempDir
    Path tempDir;

    private GeneratedImageStore store;

    @BeforeEach
    void setUp() {
        store = new GeneratedImageStore(tempDir.toString(), 365, 100);
        store.init();
    }

    @AfterEach
    void tearDown() {
        store.shutdown();
    }

    @Test
    void fullImageIsCachedFullResolutionJpegAndSmallerThanPng() throws IOException {
        String name = storeNoisePng(1100, 1100);
        Path original = store.resolve(name);
        assertThat(Files.size(original)).isGreaterThan(1_800_000L);

        Path full = store.full(name);

        assertThat(full).isNotNull();
        assertThat(full.getFileName().toString()).isEqualTo(name + ".full.jpg");
        assertThat(Files.size(full)).isLessThan(Files.size(original));
        BufferedImage decoded = ImageIO.read(full.toFile());
        assertThat(decoded.getWidth()).isEqualTo(1100);
        assertThat(decoded.getHeight()).isEqualTo(1100);
        assertThat(store.full(name)).isEqualTo(full);
    }

    @Test
    void smallImageKeepsOriginalForFullImage() throws IOException {
        String name = storeSmallPng(64, 64);
        Path original = store.resolve(name);
        assertThat(store.full(name)).isEqualTo(original);
    }

    @Test
    void cleanupRemovesFullCacheWithOriginal() throws IOException {
        String name = storeNoisePng(1100, 1100);
        Path original = store.resolve(name);
        Path full = store.full(name);
        assertThat(full).isNotNull();
        assertThat(Files.isRegularFile(full)).isTrue();

        store.cleanup();
        assertThat(Files.isRegularFile(full)).isTrue();

        Files.setLastModifiedTime(original, FileTime.from(Instant.now().minus(2, ChronoUnit.DAYS)));
        GeneratedImageStore shortLived = new GeneratedImageStore(tempDir.toString(), 1, 100);
        try {
            shortLived.cleanup();
        } finally {
            shortLived.shutdown();
        }
        assertThat(Files.exists(original)).isFalse();
        assertThat(Files.exists(full)).isFalse();
    }

    private String storeNoisePng(int width, int height) throws IOException {
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        Random random = new Random(42);
        for (int y = 0; y < height; y++) {
            for (int x = 0; x < width; x++) {
                image.setRGB(x, y, random.nextInt(0x1000000));
            }
        }
        return storePng(image);
    }

    private String storeSmallPng(int width, int height) throws IOException {
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        return storePng(image);
    }

    private String storePng(BufferedImage image) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(image, "png", out);
        String dataUrl = "data:image/png;base64," + Base64.getEncoder().encodeToString(out.toByteArray());
        String url = store.store(dataUrl, "image/png");
        return url.substring(url.lastIndexOf('/') + 1);
    }
}
