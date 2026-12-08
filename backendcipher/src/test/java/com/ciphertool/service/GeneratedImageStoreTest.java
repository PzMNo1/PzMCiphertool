package com.ciphertool.service;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;

class GeneratedImageStoreTest {

    private static final byte[] PNG_BYTES = Base64.getDecoder().decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==");

    @TempDir
    Path tempDir;

    private GeneratedImageStore store;

    private GeneratedImageStore store() {
        if (store == null) {
            store = new GeneratedImageStore(tempDir.toString(), 365, 100);
            store.init();
        }
        return store;
    }

    @AfterEach
    void tearDown() {
        if (store != null) store.shutdown();
    }

    @Test
    void storesDataUrlAsFileAndReturnsReplayableUrl() throws Exception {
        String dataUrl = "data:image/png;base64," + Base64.getEncoder().encodeToString(PNG_BYTES);

        String url = store().store(dataUrl, "image/png");

        assertThat(url).startsWith("/api/images/generated/img_").endsWith(".png");
        String name = url.substring("/api/images/generated/".length());
        Path file = store().resolve(name);
        assertThat(file).isNotNull();
        assertThat(Files.readAllBytes(file)).isEqualTo(PNG_BYTES);
        assertThat(store().mimeType(name)).isEqualTo("image/png");
    }

    @Test
    void keepsAlreadyMaterializedUrlAndRejectsUnsafeNames() {
        assertThat(store().store("/api/images/generated/img_existing.png", "image/png"))
                .isEqualTo("/api/images/generated/img_existing.png");
        assertThat(store().resolve("../secret.png")).isNull();
        assertThat(store().resolve("not-an-image.txt")).isNull();
    }

    @Test
    void cleanupRemovesExpiredFilesOnly() throws Exception {
        String dataUrl = "data:image/png;base64," + Base64.getEncoder().encodeToString(PNG_BYTES);
        String expiredUrl = store().store(dataUrl, "image/png");
        String freshUrl = store().store(dataUrl, "image/png");
        Path expired = store().resolve(expiredUrl.substring("/api/images/generated/".length()));
        Files.setLastModifiedTime(expired, FileTime.fromMillis(System.currentTimeMillis() - 400L * 24 * 60 * 60 * 1000));

        store().cleanup();

        assertThat(Files.exists(expired)).isFalse();
        assertThat(store().resolve(freshUrl.substring("/api/images/generated/".length()))).isNotNull();
    }

    @Test
    void invalidBase64IsLeftUntouched() {
        String dataUrl = "data:image/png;base64,not-valid-base64!!";

        assertThat(store().store(dataUrl, "image/png")).isEqualTo(dataUrl);
    }

    @Test
    void storesSvgMimeAsPngExtensionWhenMimeIsUnknown() {
        String dataUrl = "data:image/png;base64," + Base64.getEncoder().encodeToString("hello".getBytes(StandardCharsets.UTF_8));

        String url = store().store(dataUrl, "text/plain");

        assertThat(url).endsWith(".png");
    }
}
