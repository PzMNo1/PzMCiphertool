package com.ciphertool.service;

import com.ciphertool.service.impl.AgentJobServiceImpl;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.Mockito;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;

class AgentJobImageMigrationTest {

    private static final String PNG_BASE64 =
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

    @TempDir
    Path tempDir;

    private AgentJobServiceImpl service;

    @AfterEach
    void tearDown() {
        if (service != null) service.shutdown();
    }

    @Test
    void legacyBase64ImageResultIsMigratedToReplayableFileUrl() throws Exception {
        Path jobsDir = tempDir.resolve("agent-jobs");
        Path imagesDir = tempDir.resolve("generated-images");
        Path jobDir = jobsDir.resolve("job_legacy000000000000");
        Files.createDirectories(jobDir);
        Files.writeString(jobDir.resolve("job.json"), """
                {"id":"job_legacy000000000000","kind":"image","account":"u1",
                 "chatId":"chat1","messageId":"msg1","promptPreview":"legacy",
                 "createdAt":1,"updatedAt":1,"acknowledged":false}
                """, StandardCharsets.UTF_8);
        Files.writeString(jobDir.resolve("state.json"), """
                {"version":"agent-job-state-v1","status":"completed","phase":"completed",
                 "seq":1,"contentVersion":1,"content":"已生成图片。","error":"","progress":100,
                 "events":[],
                 "result":{"content":"已生成图片。","images":[
                   {"url":"data:image/png;base64,%s","mimeType":"image/png","revisedPrompt":""}]}}
                """.formatted(PNG_BASE64), StandardCharsets.UTF_8);

        GeneratedImageStore store = new GeneratedImageStore(imagesDir.toString(), 365, 100);
        store.init();
        try {
            service = new AgentJobServiceImpl(
                    new ObjectMapper(),
                    store,
                    Mockito.mock(ImageGenerationService.class),
                    Mockito.mock(VideoGenerationService.class),
                    jobsDir.toString(),
                    tempDir.resolve("run-job.js").toString(),
                    tempDir.resolve("run-engineering-job.js").toString(),
                    "",
                    "",
                    "",
                    "",
                    false,
                    tempDir.resolve("sandbox-run.sh").toString(),
                    "deepseek-flash",
                    "",
                    "",
                    1_500_000L,
                    tempDir.toString(),
                    "",
                    "",
                    8080,
                    1_800_000L,
                    7,
                    300,
                    900L);
            service.init();

            Path file = awaitMigratedState(jobDir.resolve("state.json"));
            String state = Files.readString(file, StandardCharsets.UTF_8);
            assertThat(state).doesNotContain("data:image/png;base64").contains("/api/images/generated/img_");
            String name = state.substring(state.indexOf("/api/images/generated/") + "/api/images/generated/".length());
            name = name.substring(0, name.indexOf('"'));
            Path stored = store.resolve(name);
            assertThat(stored).isNotNull();
            assertThat(Files.readAllBytes(stored)).isEqualTo(Base64.getDecoder().decode(PNG_BASE64));
        } finally {
            store.shutdown();
        }
    }

    private Path awaitMigratedState(Path stateFile) throws Exception {
        for (int attempt = 0; attempt < 60; attempt += 1) {
            if (Files.isRegularFile(stateFile)) {
                String state = Files.readString(stateFile, StandardCharsets.UTF_8);
                if (state.contains("/api/images/generated/img_")) return stateFile;
            }
            Thread.sleep(250);
        }
        throw new AssertionError("legacy image result was not migrated in time");
    }
}
