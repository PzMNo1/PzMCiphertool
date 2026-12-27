package com.ciphertool.service.impl;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONArray;
import com.alibaba.fastjson2.JSONObject;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Locale;

/**
 * 生图提示词扩写：文生图前先用 LLM 把用户输入扩写成完整的画面提示词。
 *
 * <p>与微信群生图保持一致：默认使用同一份扩写系统提示词；改图（带参考图）默认不扩写；
 * 扩写关闭、失败、超时或返回空内容时一律回退原提示词，不影响生图主流程。</p>
 */
@Slf4j
@Service
public class ImagePromptEnhancer {

    public static final String DEFAULT_SYSTEM_PROMPT =
            "以【用户输入主要信息】为主题，层次突出。中央主体为明确的高端展示，高清细腻，清晰可见，完整呈现，顶尖艺术级完成度。"
                    + "整体保持高级克制、非色情、非挑逗，非动漫、非cosplay、非电商海报。\n\n"
                    + "版式固定：主标题+副标题+导语；引线标注；所有文字必须清晰规整可读，不要乱码。"
                    + "背景质感，整体高级、克制、专业、可收藏。 "
                    + "主题文字与说明围绕【用户输入主要信息】展开，体现该主题的材质、纹样、色彩寓意与结构拆解。";

    private static final String USER_INPUT_PLACEHOLDER = "【用户输入主要信息】";
    private static final String ASPECT_MARKER = "\n\n【画幅】";
    public static final String REFERENCE_INSTRUCTION = "参考图仅用于构图、版式、光影、材质与风格参考，不要照搬参考图中的原有主体、人物身份、品牌标志、文字或水印，按以下描述重新创作。";
    private static final String[] CONTINUATION_MARKERS = {"【前序图片记录】", "【本轮精调要求】", "【连续性规则】"};
    private static final int MAX_OUTPUT_TOKENS = 1200;
    private static final int MAX_THINKING_OUTPUT_TOKENS = 4096;

    private final HttpClient httpClient;
    private final ImagePromptSuperAgent superAgent;
    private final String apiKey;
    private final String apiUrl;
    private final String model;
    private final String systemPrompt;
    private final boolean enabled;
    private final boolean enhanceEdits;
    private final boolean thinkingEnabled;
    private final int maxChars;
    private final double temperature;
    private final long timeoutSeconds;

    public ImagePromptEnhancer(
            @Value("${llm.api-key:}") String llmApiKey,
            @Value("${llm.base-url:https://api.deepseek.com/v1}") String llmBaseUrl,
            @Value("${llm.model:deepseek-flash}") String llmModel,
            @Value("${image.prompt-enhance:true}") String enabled,
            @Value("${image.prompt-enhance-system:}") String systemPrompt,
            @Value("${image.prompt-enhance-model:}") String enhanceModel,
            @Value("${image.prompt-enhance-max-chars:2000}") String maxChars,
            @Value("${image.prompt-enhance-timeout-seconds:30}") String timeoutSeconds,
            @Value("${image.prompt-enhance-temperature:0.7}") String temperature,
            @Value("${image.prompt-enhance-edits:false}") String enhanceEdits,
            @Value("${image.prompt-enhance-thinking:true}") String thinkingEnabled,
            ImagePromptSuperAgent superAgent) {
        String key = llmApiKey == null ? "" : llmApiKey.trim();
        String base = llmBaseUrl == null ? "" : llmBaseUrl.trim();
        this.apiKey = key;
        this.apiUrl = resolveChatCompletionsUrl(base.isBlank() ? "https://api.deepseek.com/v1" : base);
        String fallbackModel = llmModel == null || llmModel.isBlank() ? "deepseek-flash" : llmModel.trim();
        String customModel = enhanceModel == null ? "" : enhanceModel.trim();
        this.model = customModel.isBlank() ? fallbackModel : customModel;
        this.enabled = parseBoolean(enabled, true);
        this.enhanceEdits = parseBoolean(enhanceEdits, false);
        this.thinkingEnabled = parseBoolean(thinkingEnabled, true);
        this.superAgent = superAgent;
        this.systemPrompt = normalizeSystemPrompt(systemPrompt);
        this.maxChars = clampInt(parseInt(maxChars, 2000), 200, 20000);
        this.timeoutSeconds = clampLong(parseLong(timeoutSeconds, 30), 5, 90);
        this.temperature = clampDouble(parseDouble(temperature, 0.7), 0.0, 2.0);
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(Math.min(10, this.timeoutSeconds)))
                .build();
    }

    public boolean isEnabled() {
        return enabled;
    }

    /**
     * 扩写提示词（只返回提示词文本，保留旧调用方兼容）。
     */
    public String enhance(String prompt, boolean edit) {
        return enhanceDetail(prompt, edit).getPrompt();
    }

    /**
     * 扩写提示词并返回详情：最终提示词、super-agent 选中的模板参考图与模板 id。
     * 任何失败都返回原提示词且不带参考图；带参考图的改图默认不扩写；续图模板不扩写。
     * 前端追加在末尾的【画幅】指令会保留在扩写结果之后，避免扩写丢掉画幅约束。
     */
    public ImagePromptEnhancement enhanceDetail(String prompt, boolean edit) {
        String original = prompt == null ? "" : prompt;
        if (!enabled || original.isBlank() || apiKey.isBlank()) {
            return ImagePromptEnhancement.textOnly(original);
        }
        if (edit && !enhanceEdits) return ImagePromptEnhancement.textOnly(original);
        if (isContinuationPrompt(original)) return ImagePromptEnhancement.textOnly(original);

        String suffix = "";
        String core = original;
        int markerIndex = original.lastIndexOf(ASPECT_MARKER);
        if (markerIndex >= 0) {
            core = original.substring(0, markerIndex);
            suffix = original.substring(markerIndex);
        }
        core = core.trim();
        if (core.isBlank()) return ImagePromptEnhancement.textOnly(original);

        try {
            // 优先由工程模式同款 super-agent 识别用户输入、检索提示词库并生成最终提示词；
            // super-agent 未启用、失败或超时时回退到原来的 LLM 扩写。
            String enhanced = null;
            List<String> referenceUrls = List.of();
            List<String> templateIds = List.of();
            if (superAgent != null && superAgent.isEnabled()) {
                ImagePromptSuperAgent.Expansion expansion = superAgent.expand(core);
                if (expansion != null) {
                    enhanced = expansion.getPrompt();
                    referenceUrls = expansion.getReferenceImageUrls();
                    templateIds = expansion.getTemplateIds();
                }
            }
            boolean viaSuperAgent = enhanced != null && !enhanced.isBlank();
            if (!viaSuperAgent) {
                enhanced = requestExpansion(core);
                referenceUrls = List.of();
                templateIds = List.of();
            }
            if (enhanced == null || enhanced.isBlank()) {
                log.warn("image prompt enhance returned empty output; keeping original prompt");
                return ImagePromptEnhancement.textOnly(original);
            }
            if (!referenceUrls.isEmpty() && !enhanced.contains("参考图")) {
                enhanced = REFERENCE_INSTRUCTION + "\n\n" + enhanced;
            }
            enhanced = truncate(enhanced.trim(), maxChars);
            log.info("image prompt enhanced chars={}->{} via={} model={} thinking={} refs={} templates={}",
                    core.length(), enhanced.length(), viaSuperAgent ? "super-agent" : "llm", model, thinkingEnabled,
                    referenceUrls.size(), templateIds);
            return new ImagePromptEnhancement(enhanced + suffix, referenceUrls, templateIds);
        } catch (Exception e) {
            log.warn("image prompt enhance failed ({}), keeping original prompt", e.getMessage());
            return ImagePromptEnhancement.textOnly(original);
        }
    }

    private String requestExpansion(String core) throws Exception {
        String system = systemPrompt.replace(USER_INPUT_PLACEHOLDER, core);
        JSONArray messages = new JSONArray();
        JSONObject systemMessage = new JSONObject();
        systemMessage.put("role", "system");
        systemMessage.put("content", system);
        messages.add(systemMessage);
        JSONObject userMessage = new JSONObject();
        userMessage.put("role", "user");
        userMessage.put("content", core);
        messages.add(userMessage);

        JSONObject payload = new JSONObject();
        payload.put("model", model);
        payload.put("messages", messages);
        payload.put("stream", false);
        // 仅 DeepSeek 渠道下发 thinking 字段，避免其他 OpenAI 兼容渠道不认识。
        String lowerModel = model.toLowerCase(Locale.ROOT);
        String lowerUrl = apiUrl.toLowerCase(Locale.ROOT);
        boolean deepSeek = lowerModel.contains("deepseek") || lowerUrl.contains("deepseek");
        boolean reasoning = deepSeek && thinkingEnabled;
        payload.put("max_tokens", reasoning ? MAX_THINKING_OUTPUT_TOKENS : MAX_OUTPUT_TOKENS);
        // DeepSeek 思考模式不传 temperature（与官方客户端一致）；思考会占用 token，
        // 因此思考模式下放宽 max_tokens，避免还没写出扩写结果就被截断导致回退原文。
        if (!reasoning) {
            payload.put("temperature", temperature);
        }
        if (deepSeek) {
            JSONObject thinking = new JSONObject();
            thinking.put("type", thinkingEnabled ? "enabled" : "disabled");
            payload.put("thinking", thinking);
        }

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(apiUrl))
                .timeout(Duration.ofSeconds(timeoutSeconds))
                .header("Content-Type", "application/json")
                .header("Authorization", "Bearer " + apiKey)
                .POST(HttpRequest.BodyPublishers.ofString(payload.toJSONString(), StandardCharsets.UTF_8))
                .build();
        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            log.warn("image prompt enhance LLM error {}: {}", response.statusCode(), preview(sanitize(response.body()), 300));
            return null;
        }
        JSONObject body = JSON.parseObject(response.body());
        if (body == null || body.containsKey("error")) {
            log.warn("image prompt enhance LLM error body: {}", preview(sanitize(response.body()), 300));
            return null;
        }
        JSONArray choices = body.getJSONArray("choices");
        if (choices == null || choices.isEmpty()) return null;
        JSONObject first = choices.getJSONObject(0);
        if (first == null) return null;
        JSONObject message = first.getJSONObject("message");
        if (message == null) return null;
        String content = message.getString("content");
        if (content == null) return null;
        content = content.trim();
        // 部分模型会把整段提示词包在 Markdown 代码块里，去掉外层代码围栏。
        if (content.startsWith("```")) {
            int firstLineEnd = content.indexOf('\n');
            if (firstLineEnd >= 0) content = content.substring(firstLineEnd + 1);
            if (content.endsWith("```")) content = content.substring(0, content.length() - 3);
            content = content.trim();
        }
        return content;
    }

    private boolean isContinuationPrompt(String prompt) {
        for (String marker : CONTINUATION_MARKERS) {
            if (prompt.contains(marker)) return true;
        }
        return false;
    }

    private String normalizeSystemPrompt(String value) {
        String custom = value == null ? "" : value.trim().replace("\\n", "\n");
        return custom.isBlank() ? DEFAULT_SYSTEM_PROMPT : custom;
    }

    private String resolveChatCompletionsUrl(String baseUrl) {
        String normalized = baseUrl;
        while (normalized.endsWith("/")) {
            normalized = normalized.substring(0, normalized.length() - 1);
        }
        if (normalized.endsWith("/chat/completions")) return normalized;
        return normalized + "/chat/completions";
    }

    private static String truncate(String value, int max) {
        if (value == null) return "";
        if (value.length() <= max) return value;
        int end = Math.max(0, max);
        if (end > 0 && Character.isHighSurrogate(value.charAt(end - 1))) end--;
        return value.substring(0, end);
    }

    private static boolean parseBoolean(String value, boolean fallback) {
        if (value == null || value.isBlank()) return fallback;
        String normalized = value.trim().toLowerCase(Locale.ROOT);
        return switch (normalized) {
            case "1", "true", "yes", "on" -> true;
            case "0", "false", "no", "off" -> false;
            default -> fallback;
        };
    }

    private static int parseInt(String value, int fallback) {
        try {
            return Integer.parseInt(value == null ? "" : value.trim());
        } catch (Exception e) {
            return fallback;
        }
    }

    private static long parseLong(String value, long fallback) {
        try {
            return Long.parseLong(value == null ? "" : value.trim());
        } catch (Exception e) {
            return fallback;
        }
    }

    private static double parseDouble(String value, double fallback) {
        try {
            return Double.parseDouble(value == null ? "" : value.trim());
        } catch (Exception e) {
            return fallback;
        }
    }

    private static int clampInt(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }

    private static long clampLong(long value, long min, long max) {
        return Math.max(min, Math.min(max, value));
    }

    private static double clampDouble(double value, double min, double max) {
        if (Double.isNaN(value)) return min;
        return Math.max(min, Math.min(max, value));
    }

    private static String sanitize(String text) {
        if (text == null) return "";
        return text.replaceAll("(?i)\\bsk-[A-Za-z0-9_\\-]{6,}", "sk-****");
    }

    private static String preview(String text, int max) {
        String value = sanitize(text);
        return value.length() <= max ? value : value.substring(0, max) + "...";
    }
}
