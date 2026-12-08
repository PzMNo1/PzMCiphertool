package com.ciphertool.service.impl;

import com.ciphertool.dto.AgentJobRequest;
import com.ciphertool.dto.VideoGenerationResponse;
import com.ciphertool.service.ImageGenerationService;
import com.ciphertool.service.VideoGenerationService;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.Mockito;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

/**
 * 视频任务卡在同一个进度时，不能被轮询写状态“续命”而绕过停滞判定。
 */
class AgentJobServiceImplVideoStallTest {

    @TempDir
    Path tempDir;

    private AgentJobServiceImpl service;
    private VideoGenerationService videoService;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        videoService = Mockito.mock(VideoGenerationService.class);

        VideoGenerationResponse submitted = new VideoGenerationResponse();
        submitted.setTaskId("muse_test");
        submitted.setStatus("queued");
        submitted.setProgress(10);
        when(videoService.submit(any())).thenReturn(submitted);

        VideoGenerationResponse processing = new VideoGenerationResponse();
        processing.setTaskId("muse_test");
        processing.setStatus("processing");
        processing.setProgress(10);
        when(videoService.status("muse_test")).thenReturn(processing);

        service = new AgentJobServiceImpl(
                objectMapper,
                Mockito.mock(ImageGenerationService.class),
                videoService,
                tempDir.resolve("jobs").toString(),
                tempDir.resolve("run-job.js").toString(),
                tempDir.resolve("frontend").toString(),
                "",
                "",
                8080,
                1_800_000L,
                7,
                300,
                120L);
    }

    @AfterEach
    void tearDown() {
        if (service != null) {
            service.shutdown();
        }
    }

    @Test
    void stalledVideoProgressIsReapedInsteadOfPolledForever() throws Exception {
        AgentJobRequest request = new AgentJobRequest();
        request.setKind("video");
        request.setChatId("chat_test");
        request.setMessageId("assistant_test");
        ObjectNode payload = objectMapper.createObjectNode();
        payload.put("prompt", "夜景延时视频");
        request.setPayload(payload);

        service.submit("acct", "Bearer token", request);

        Object job = awaitJobProgress(10, "processing");
        Path stateFile = stateFile(job);
        long mtimeAt10Percent = Files.getLastModifiedTime(stateFile).toMillis();

        Method refresh = method("refreshVideoJob", job.getClass());
        Method reap = method("reapAndCleanup");

        // 上游仍然只返回 10%：不应重写 state.json，否则 mtime 会一直被刷新。
        Thread.sleep(30);
        refresh.invoke(service, job);
        assertThat(Files.getLastModifiedTime(stateFile).toMillis())
                .as("unchanged progress must not rewrite state.json")
                .isEqualTo(mtimeAt10Percent);
        assertThat(Files.readString(stateFile)).contains("\"progress\":10");

        // 真实进度变化必须落盘，并重新计算停滞窗口。
        long oldMtime = System.currentTimeMillis() - 60_000L;
        Files.setLastModifiedTime(stateFile, FileTime.fromMillis(oldMtime));
        VideoGenerationResponse advanced = new VideoGenerationResponse();
        advanced.setTaskId("muse_test");
        advanced.setStatus("processing");
        advanced.setProgress(65);
        when(videoService.status("muse_test")).thenReturn(advanced);
        refresh.invoke(service, job);

        assertThat(Files.readString(stateFile)).contains("\"progress\":65");
        assertThat(Files.getLastModifiedTime(stateFile).toMillis())
                .as("real progress change must rewrite state.json")
                .isGreaterThan(oldMtime);

        // 模拟 15 分钟内没有新的真实进度：后台清理线程应结束任务而不是无限轮询。
        Files.setLastModifiedTime(stateFile, FileTime.fromMillis(System.currentTimeMillis() - 3 * 60_000L));
        reap.invoke(service);

        String state = Files.readString(stateFile);
        assertThat(state).contains("\"status\":\"failed\"");
        assertThat(state).contains("视频生成超过");
        assertThat(state).contains("没有进展");
    }

    private Object awaitJobProgress(int progress, String phase) throws Exception {
        long deadline = System.currentTimeMillis() + 5_000L;
        while (System.currentTimeMillis() < deadline) {
            Object job = firstJob();
            if (job != null) {
                Path state = stateFile(job);
                if (Files.isRegularFile(state)) {
                    String text = Files.readString(state);
                    if (text.contains("\"progress\":" + progress)
                            && text.contains("\"phase\":\"" + phase + "\"")) {
                        return job;
                    }
                }
            }
            Thread.sleep(50L);
        }
        throw new AssertionError("video job did not reach progress " + progress);
    }

    private Object firstJob() throws Exception {
        Field jobsField = AgentJobServiceImpl.class.getDeclaredField("jobs");
        jobsField.setAccessible(true);
        Map<?, ?> jobs = (Map<?, ?>) jobsField.get(service);
        return jobs.isEmpty() ? null : jobs.values().iterator().next();
    }

    private Path stateFile(Object job) throws Exception {
        Field dirField = job.getClass().getDeclaredField("dir");
        dirField.setAccessible(true);
        return ((Path) dirField.get(job)).resolve("state.json");
    }

    private Method method(String name, Class<?>... parameterTypes) throws Exception {
        Method method = AgentJobServiceImpl.class.getDeclaredMethod(name, parameterTypes);
        method.setAccessible(true);
        return method;
    }
}
