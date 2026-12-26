package com.ciphertool.service.impl;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONArray;
import com.alibaba.fastjson2.JSONObject;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;

class ImagePromptEnhancerTest {

    private HttpServer llm;
    private final List<String> requestBodies = new CopyOnWriteArrayList<>();
    private final AtomicInteger status = new AtomicInteger(200);
    private volatile String responseContent = "扩写后的完整画面提示词";

    @BeforeEach
    void setUp() throws IOException {
        llm = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        llm.createContext("/v1/chat/completions", this::respond);
        llm.start();
    }

    @AfterEach
    void tearDown() {
        llm.stop(0);
    }

    @Test
    void expandsTextPromptAndPreservesAspectSuffix() {
        ImagePromptEnhancer enhancer = enhancer("true", "", "", "2000", "false");
        String suffix = "\n\n【画幅】3:4 竖版（2480×3312），请按此比例构图，主体和文字完整落在画布内。";

        String result = enhancer.enhance("一只猫" + suffix, false);

        assertThat(result).isEqualTo("扩写后的完整画面提示词" + suffix);
        assertThat(requestBodies).hasSize(1);
        JSONObject payload = JSON.parseObject(requestBodies.get(0));
        assertThat(payload.getString("model")).isEqualTo("deepseek-flash");
        assertThat(payload.getBooleanValue("stream")).isFalse();
        assertThat(payload.getIntValue("max_tokens")).isEqualTo(1200);
        assertThat(payload.getDoubleValue("temperature")).isEqualTo(0.7);
        assertThat(payload.getJSONObject("thinking").getString("type")).isEqualTo("disabled");
        JSONArray messages = payload.getJSONArray("messages");
        assertThat(messages).hasSize(2);
        assertThat(messages.getJSONObject(0).getString("role")).isEqualTo("system");
        assertThat(messages.getJSONObject(0).getString("content"))
                .startsWith("以一只猫为主题")
                .contains("版式固定：主标题+副标题+导语")
                .doesNotContain("【用户输入主要信息】");
        assertThat(messages.getJSONObject(1).getString("content")).isEqualTo("一只猫");
    }

    @Test
    void doesNotExpandEditsByDefault() {
        ImagePromptEnhancer enhancer = enhancer("true", "", "", "2000", "false");
        String original = "把背景换成雪山，建筑保持不变";

        assertThat(enhancer.enhance(original, true)).isEqualTo(original);
        assertThat(requestBodies).isEmpty();
    }

    @Test
    void canEnableExpansionForEdits() {
        ImagePromptEnhancer enhancer = enhancer("true", "", "", "2000", "true");
        String original = "把背景换成雪山，建筑保持不变";

        assertThat(enhancer.enhance(original, true)).startsWith("扩写后的完整画面提示词");
        assertThat(requestBodies).hasSize(1);
    }

    @Test
    void skipsContinuationPromptTemplates() {
        ImagePromptEnhancer enhancer = enhancer("true", "", "", "2000", "false");
        String original = "这是同一会话中的连续图片精调，不是重新创作。\n【前序图片记录】\n第1轮用户要求：一只猫";

        assertThat(enhancer.enhance(original, false)).isEqualTo(original);
        assertThat(requestBodies).isEmpty();
    }

    @Test
    void fallsBackToOriginalWhenLlmFails() {
        status.set(500);
        ImagePromptEnhancer enhancer = enhancer("true", "", "", "2000", "false");

        assertThat(enhancer.enhance("一只猫", false)).isEqualTo("一只猫");
    }

    @Test
    void fallsBackToOriginalWhenResponseHasNoContent() {
        responseContent = "";
        ImagePromptEnhancer enhancer = enhancer("true", "", "", "2000", "false");

        assertThat(enhancer.enhance("一只猫", false)).isEqualTo("一只猫");
    }

    @Test
    void respectsDisabledSwitch() {
        ImagePromptEnhancer enhancer = enhancer("0", "", "", "2000", "false");

        assertThat(enhancer.isEnabled()).isFalse();
        assertThat(enhancer.enhance("一只猫", false)).isEqualTo("一只猫");
        assertThat(requestBodies).isEmpty();
    }

    @Test
    void truncatesToMaxChars() {
        responseContent = "a".repeat(250);
        ImagePromptEnhancer enhancer = enhancer("true", "", "", "200", "false");

        assertThat(enhancer.enhance("一只猫", false)).isEqualTo("a".repeat(200));
    }

    @Test
    void supportsCustomSystemPromptAndModel() {
        responseContent = "自定义扩写";
        ImagePromptEnhancer enhancer = new ImagePromptEnhancer(
                "test-key",
                "http://127.0.0.1:" + llm.getAddress().getPort() + "/v1",
                "deepseek-flash",
                "1",
                "自定义系统提示词\\n主题：",
                "deepseek-chat",
                "2000",
                "5",
                "0.3",
                "false",
                "false",
                null
        );

        assertThat(enhancer.enhance("一只猫", false)).isEqualTo("自定义扩写");
        JSONObject payload = JSON.parseObject(requestBodies.get(0));
        assertThat(payload.getString("model")).isEqualTo("deepseek-chat");
        assertThat(payload.getDoubleValue("temperature")).isEqualTo(0.3);
        assertThat(payload.getJSONArray("messages").getJSONObject(0).getString("content"))
                .isEqualTo("自定义系统提示词\n主题：");
    }

    @Test
    void enablesThinkingForDeepSeekAndOmitsTemperature() {
        responseContent = "思考后的扩写";
        ImagePromptEnhancer enhancer = new ImagePromptEnhancer(
                "test-key",
                "http://127.0.0.1:" + llm.getAddress().getPort() + "/v1",
                "deepseek-flash",
                "true",
                "",
                "",
                "2000",
                "5",
                "1.4",
                "false",
                "true",
                null
        );

        assertThat(enhancer.enhance("一只猫", false)).isEqualTo("思考后的扩写");
        JSONObject payload = JSON.parseObject(requestBodies.get(0));
        assertThat(payload.getJSONObject("thinking").getString("type")).isEqualTo("enabled");
        assertThat(payload.getIntValue("max_tokens")).isEqualTo(4096);
        assertThat(payload.containsKey("temperature")).isFalse();
    }

    private ImagePromptEnhancer enhancer(String enabled, String systemPrompt, String model,
                                         String maxChars, String enhanceEdits) {
        return new ImagePromptEnhancer(
                "test-key",
                "http://127.0.0.1:" + llm.getAddress().getPort() + "/v1",
                "deepseek-flash",
                enabled,
                systemPrompt,
                model,
                maxChars,
                "5",
                "0.7",
                enhanceEdits,
                "false",
                null
        );
    }

    private void respond(HttpExchange exchange) throws IOException {
        requestBodies.add(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
        JSONObject message = new JSONObject();
        message.put("role", "assistant");
        message.put("content", responseContent);
        JSONObject choice = new JSONObject();
        choice.put("index", 0);
        choice.put("message", message);
        JSONArray choices = new JSONArray();
        choices.add(choice);
        JSONObject body = new JSONObject();
        body.put("choices", choices);
        byte[] bytes = body.toJSONString().getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json");
        exchange.sendResponseHeaders(status.get(), bytes.length);
        try (OutputStream output = exchange.getResponseBody()) {
            output.write(bytes);
        }
    }
}
