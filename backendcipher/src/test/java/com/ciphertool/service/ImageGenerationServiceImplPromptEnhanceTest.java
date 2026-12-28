package com.ciphertool.service;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONObject;
import com.ciphertool.dto.ImageGenerationRequest;
import com.ciphertool.dto.ImageGenerationResponse;
import com.ciphertool.service.impl.ImageGenerationServiceImpl;
import com.ciphertool.service.impl.ImagePromptEnhancement;
import com.ciphertool.service.impl.ImagePromptEnhancer;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.Base64;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.assertj.core.api.Assertions.assertThat;

class ImageGenerationServiceImplPromptEnhanceTest {

    private static final String PNG_BASE64 =
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

    @TempDir
    Path tempDir;

    private HttpServer llm;
    private HttpServer imageUpstream;
    private GeneratedImageStore store;
    private final List<String> llmRequests = new CopyOnWriteArrayList<>();
    private final List<String> imageRequests = new CopyOnWriteArrayList<>();
    private final List<String> imageRequestPaths = new CopyOnWriteArrayList<>();
    private volatile String enhancedContent = "扩写后的完整画面提示词";
    private volatile boolean includeBrokenUrlWithB64 = false;

    @BeforeEach
    void setUp() throws IOException {
        llm = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        llm.createContext("/v1/chat/completions", exchange -> {
            llmRequests.add(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            JSONObject message = new JSONObject();
            message.put("role", "assistant");
            message.put("content", enhancedContent);
            JSONObject choice = new JSONObject();
            choice.put("message", message);
            JSONObject body = new JSONObject();
            body.put("choices", List.of(choice));
            respond(exchange, 200, body.toJSONString());
        });
        llm.start();

        imageUpstream = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        imageUpstream.createContext("/v1/images/generations", exchange -> {
            imageRequests.add(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            imageRequestPaths.add(exchange.getRequestURI().getPath());
            respond(exchange, 200, imageResponseBody());
        });
        imageUpstream.createContext("/v1/images/edits", exchange -> {
            imageRequests.add(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            imageRequestPaths.add(exchange.getRequestURI().getPath());
            respond(exchange, 200, imageResponseBody());
        });
        imageUpstream.start();

        store = new GeneratedImageStore(tempDir.toString(), 365, 100);
        store.init();
    }

    @AfterEach
    void tearDown() {
        llm.stop(0);
        imageUpstream.stop(0);
        store.shutdown();
    }

    @Test
    void generationSendsEnhancedPromptToImageApiAndKeepsAspectDirective() {
        ImageGenerationServiceImpl service = service();
        ImageGenerationRequest request = new ImageGenerationRequest();
        String suffix = "\n\n【画幅】3:4 竖版（2480×3312），请按此比例构图，主体和文字完整落在画布内。";
        request.setPrompt("一只猫" + suffix);

        ImageGenerationResponse response = service.generate(request);

        assertThat(response.getImages()).hasSize(1);
        assertThat(llmRequests).hasSize(1);
        JSONObject llmPayload = JSON.parseObject(llmRequests.get(0));
        assertThat(llmPayload.getJSONArray("messages").getJSONObject(0).getString("content")).isEqualTo("一只猫");
        assertThat(imageRequests).hasSize(1);
        JSONObject imagePayload = JSON.parseObject(imageRequests.get(0));
        assertThat(imagePayload.getString("prompt")).isEqualTo("扩写后的完整画面提示词" + suffix);
        assertThat(imagePayload.getString("response_format")).isEqualTo("b64_json");
    }

    @Test
    void editRequestSkipsEnhancementButStillGenerates() {
        ImageGenerationServiceImpl service = service();
        ImageGenerationRequest request = new ImageGenerationRequest();
        request.setPrompt("把背景换成雪山，建筑保持不变");
        request.setReferenceImage("data:image/png;base64," + PNG_BASE64);

        ImageGenerationResponse response = service.generate(request);

        assertThat(response.getImages()).hasSize(1);
        assertThat(llmRequests).isEmpty();
        assertThat(imageRequests).hasSize(1);
        JSONObject imagePayload = JSON.parseObject(imageRequests.get(0));
        assertThat(imagePayload.getString("prompt"))
                .isEqualTo("把背景换成雪山，建筑保持不变");
        // 回归：编辑接口不传 response_format 时上游只返回失效的外部 url，必须显式要求 b64_json。
        assertThat(imagePayload.getString("response_format")).isEqualTo("b64_json");
    }

    @Test
    void prefersB64JsonOverExternalUrlWhenBothAreReturned() {
        includeBrokenUrlWithB64 = true;
        ImageGenerationServiceImpl service = service();
        ImageGenerationRequest request = new ImageGenerationRequest();
        request.setPrompt("一只猫");

        ImageGenerationResponse response = service.generate(request);

        assertThat(response.getImages()).hasSize(1);
        assertThat(response.getImages().get(0).getUrl())
                .startsWith("/api/images/generated/");
    }

    @Test
    void templateReferenceImageIsAttachedToEditsRequest() {
        ImagePromptEnhancer enhancer = new ImagePromptEnhancer(
                "test-llm-key",
                "http://127.0.0.1:" + llm.getAddress().getPort() + "/v1",
                "deepseek-flash",
                "true",
                "",
                "",
                "2000",
                "5",
                "0.7",
                "false",
                "false",
                null
        ) {
            @Override
            public ImagePromptEnhancement enhanceDetail(String prompt, boolean edit) {
                return new ImagePromptEnhancement(
                        "扩写后的完整画面提示词",
                        List.of("https://raw.githubusercontent.com/example/ref.png"),
                        List.of("template-1"));
            }
        };
        ImageGenerationServiceImpl service = new ImageGenerationServiceImpl(
                "test-image-key",
                "http://127.0.0.1:" + imageUpstream.getAddress().getPort() + "/v1",
                "gpt-image-test",
                "1024x1024",
                "max",
                "4k",
                60,
                store,
                enhancer
        ) {
            @Override
            protected String fetchTemplateReferenceImage(String url) {
                return "data:image/png;base64," + PNG_BASE64;
            }
        };
        ImageGenerationRequest request = new ImageGenerationRequest();
        request.setPrompt("一只猫");

        ImageGenerationResponse response = service.generate(request);

        assertThat(response.getImages()).hasSize(1);
        assertThat(llmRequests).isEmpty();
        assertThat(imageRequests).hasSize(1);
        assertThat(imageRequestPaths).containsExactly("/v1/images/edits");
        JSONObject imagePayload = JSON.parseObject(imageRequests.get(0));
        assertThat(imagePayload.getString("prompt")).isEqualTo("扩写后的完整画面提示词");
        assertThat(imagePayload.getJSONArray("images")).hasSize(1);
        assertThat(imagePayload.getJSONArray("images").getJSONObject(0).getString("image_url"))
                .isEqualTo("data:image/png;base64," + PNG_BASE64);
        assertThat(imagePayload.getString("response_format")).isEqualTo("b64_json");
    }

    @Test
    void generationStillWorksWhenEnhancementReturnsEmpty() {
        enhancedContent = "";
        ImageGenerationServiceImpl service = service();
        ImageGenerationRequest request = new ImageGenerationRequest();
        request.setPrompt("一只猫");

        ImageGenerationResponse response = service.generate(request);

        assertThat(response.getImages()).hasSize(1);
        assertThat(JSON.parseObject(imageRequests.get(0)).getString("prompt")).isEqualTo("一只猫");
    }

    private ImageGenerationServiceImpl service() {
        ImagePromptEnhancer enhancer = new ImagePromptEnhancer(
                "test-llm-key",
                "http://127.0.0.1:" + llm.getAddress().getPort() + "/v1",
                "deepseek-flash",
                "true",
                "",
                "",
                "2000",
                "5",
                "0.7",
                "false",
                "false",
                null
        );
        return new ImageGenerationServiceImpl(
                "test-image-key",
                "http://127.0.0.1:" + imageUpstream.getAddress().getPort() + "/v1",
                "gpt-image-test",
                "1024x1024",
                "max",
                "4k",
                60,
                store,
                enhancer
        );
    }

    private String imageResponseBody() {
        String extra = includeBrokenUrlWithB64 ? ",\"url\":\"http://127.0.0.1:1/missing.png\"" : "";
        return "{\"created\":1,\"data\":[{\"b64_json\":\"" + PNG_BASE64 + "\"" + extra + "}]}";
    }

    private void respond(HttpExchange exchange, int status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream output = exchange.getResponseBody()) {
            output.write(bytes);
        }
    }
}
