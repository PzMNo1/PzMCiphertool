package com.ciphertool.service.impl;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONArray;
import com.alibaba.fastjson2.JSONObject;
import com.ciphertool.dto.ImageGenerationRequest;
import com.ciphertool.dto.ImageGenerationResponse;
import com.ciphertool.service.GeneratedImageStore;
import com.ciphertool.service.ImageGenerationException;
import com.ciphertool.service.ImageGenerationService;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Slf4j
@Service
public class ImageGenerationServiceImpl implements ImageGenerationService {

    private static final int MAX_INLINE_IMAGE_BYTES = 20 * 1024 * 1024;
    private static final int MAX_REFERENCE_DATA_URL_CHARS = 20_971_520;
    private static final int MAX_TEMPLATE_REFERENCE_IMAGES = 3;
    private static final int MAX_TEMPLATE_REFERENCE_BYTES = 10 * 1024 * 1024;
    private static final Set<String> VALID_QUALITIES = Set.of("auto", "low", "medium", "high", "xhigh", "max");
    private static final Set<String> VALID_RESOLUTIONS = Set.of("1k", "2k", "4k");

    private final GeneratedImageStore generatedImageStore;
    private final ImagePromptEnhancer promptEnhancer;
    private final HttpClient httpClient;
    private final String apiKey;
    private final String generationsUrl;
    private final String editsUrl;
    private final String defaultModel;
    private final String defaultSize;
    private final String defaultQuality;
    private final String defaultResolution;
    private final long timeoutSeconds;

    public ImageGenerationServiceImpl(
            @Value("${image.api-key:${llm.api-key:}}") String apiKey,
            @Value("${image.base-url:${llm.base-url:https://api.openai.com/v1}}") String baseUrl,
            @Value("${image.model:gpt-image-2.5-sunburst}") String defaultModel,
            @Value("${image.size:1024x1024}") String defaultSize,
            @Value("${image.quality:xhigh}") String defaultQuality,
            @Value("${image.resolution:1k}") String defaultResolution,
            @Value("${image.timeout-seconds:180}") long timeoutSeconds,
            GeneratedImageStore generatedImageStore,
            ImagePromptEnhancer promptEnhancer) {
        this.generatedImageStore = generatedImageStore;
        this.promptEnhancer = promptEnhancer;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(Math.max(5, Math.min(timeoutSeconds, 300))))
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.generationsUrl = resolveGenerationsUrl(baseUrl);
        this.editsUrl = resolveEditsUrl(baseUrl);
        this.defaultModel = normalizeDefault(defaultModel, "gpt-image-2.5-sunburst");
        this.defaultSize = normalizeDefault(defaultSize, "1024x1024");
        this.defaultQuality = normalizeQuality(defaultQuality);
        this.defaultResolution = normalizeResolution(defaultResolution);
        this.timeoutSeconds = Math.max(30, Math.min(timeoutSeconds, 300));
    }

    @Override
    public ImageGenerationResponse generate(ImageGenerationRequest request) {
        if (apiKey.isBlank()) {
            throw new ImageGenerationException("IMAGE_API_KEY is not configured");
        }

        String prompt = request.getPrompt() == null ? "" : request.getPrompt().trim();
        if (prompt.isBlank()) {
            throw new IllegalArgumentException("图片生成提示不能为空");
        }

        String referenceImage = normalizeReferenceImage(request.getReferenceImage());
        boolean edit = referenceImage != null;

        // 文生图前先做提示词扩写（优先 super-agent，失败回退 LLM）；改图默认不扩写。
        // 扩写内部已兜底失败回退原文，这里再做一层保护，确保扩写异常不影响生图。
        List<String> templateReferenceUrls = List.of();
        if (promptEnhancer != null) {
            try {
                ImagePromptEnhancement enhancement = promptEnhancer.enhanceDetail(prompt, edit);
                if (enhancement != null) {
                    prompt = enhancement.getPrompt();
                    if (!edit) {
                        templateReferenceUrls = enhancement.getReferenceImageUrls();
                    }
                }
            } catch (Exception e) {
                log.warn("Image prompt enhancement skipped: {}", e.getMessage());
            }
        }

        // 提示词模板的参考图仅在文生图时附加；用户自己上传的参考图优先且保持原有语义。
        List<String> referenceImages = new ArrayList<>();
        if (referenceImage != null) {
            referenceImages.add(referenceImage);
        } else if (templateReferenceUrls != null && !templateReferenceUrls.isEmpty()) {
            for (String url : templateReferenceUrls) {
                if (referenceImages.size() >= MAX_TEMPLATE_REFERENCE_IMAGES) break;
                String dataUrl = fetchTemplateReferenceImage(url);
                if (dataUrl != null) {
                    referenceImages.add(dataUrl);
                }
            }
            if (!referenceImages.isEmpty()) {
                log.info("image template references attached={} requested={}", referenceImages.size(), templateReferenceUrls.size());
            }
        }
        boolean withReferences = !referenceImages.isEmpty();

        String size = normalizeDefault(request.getSize(), defaultSize);
        JSONObject payload = new JSONObject();
        payload.put("model", normalizeDefault(request.getModel(), defaultModel));
        payload.put("prompt", prompt);
        payload.put("size", size);
        payload.put("n", normalizeImageCount(request.getN()));
        payload.put("quality", normalizeQuality(request.getQuality()));
        // resolution 只在 size 为比例（如 3:4）时由上游采用；精确像素尺寸时上游忽略，
        // 为避免旧网关不认识该字段而报错，精确像素时不下发。
        String resolution = normalizeResolution(request.getResolution());
        if (!resolution.isBlank() && size.contains(":")) {
            payload.put("resolution", resolution);
        }
        if (withReferences) {
            // 上游编辑接口使用 JSON images[].image_url；有参考图（用户上传或模板参考图）时改走 /images/edits。
            JSONArray images = new JSONArray();
            for (String reference : referenceImages) {
                JSONObject image = new JSONObject();
                image.put("image_url", reference);
                images.add(image);
            }
            payload.put("images", images);
        } else if (supportsResponseFormat(payload.getString("model"))) {
            payload.put("response_format", "b64_json");
        }

        String endpoint = withReferences ? editsUrl : generationsUrl;
        HttpRequest httpRequest = HttpRequest.newBuilder()
                .uri(URI.create(endpoint))
                .timeout(Duration.ofSeconds(timeoutSeconds))
                .header("Authorization", "Bearer " + apiKey)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(payload.toJSONString(), StandardCharsets.UTF_8))
                .build();

        try {
            HttpResponse<String> response = httpClient.send(httpRequest, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.warn("Image API error {}: {}", response.statusCode(), preview(response.body(), 800));
                String action = withReferences ? "图片编辑接口" : "图片生成接口";
                throw new ImageGenerationException(action + "返回错误: " + response.statusCode() + imageApiErrorMessage(response.body()));
            }

            JSONObject body = JSON.parseObject(response.body());
            List<ImageGenerationResponse.ImageItem> images = parseImages(body);
            if (images.isEmpty()) {
                throw new ImageGenerationException("图片生成接口没有返回图片");
            }

            ImageGenerationResponse result = new ImageGenerationResponse();
            result.setContent("已生成图片。");
            result.setImages(persistImages(images));
            return result;
        } catch (IllegalArgumentException | ImageGenerationException e) {
            throw e;
        } catch (Exception e) {
            log.error("Image generation request failed", e);
            throw new ImageGenerationException("图片生成失败，请稍后重试", e);
        }
    }

    /**
     * 下载提示词库模板的参考图并转成 data URL 交给上游，避免上游取不到 GitHub/Twitter/YouMind 的图片。
     * 只允许提示词库中 gpt-image 来源实际使用的主机，防止 SSRF。
     */
    protected String fetchTemplateReferenceImage(String url) {
        try {
            String value = url == null ? "" : url.trim();
            if (value.startsWith("local:")) {
                return loadLocalTemplateReference(value.substring(6));
            }
            URI uri = URI.create(value);
            if (!isAllowedTemplateReferenceUri(uri)) {
                log.warn("template reference URL rejected (host/scheme not allowed): {}", preview(url, 160));
                return null;
            }
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(uri)
                    .timeout(Duration.ofSeconds(20))
                    .header("User-Agent", "Mozilla/5.0 (PzMCiphertool template-reference)")
                    .GET()
                    .build();
            HttpResponse<byte[]> response = httpClient.send(request, HttpResponse.BodyHandlers.ofByteArray());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.warn("template reference fetch failed status={} url={}", response.statusCode(), preview(url, 160));
                return null;
            }
            if (!isAllowedTemplateReferenceUri(response.uri())) {
                log.warn("template reference redirect rejected: {}", preview(String.valueOf(response.uri()), 160));
                return null;
            }
            byte[] bytes = response.body();
            if (bytes == null || bytes.length == 0) return null;
            if (bytes.length > MAX_TEMPLATE_REFERENCE_BYTES) {
                log.warn("template reference too large: {} bytes url={}", bytes.length, preview(url, 160));
                return null;
            }
            String contentType = response.headers().firstValue("Content-Type").orElse("image/png");
            String mime = contentType.split(";")[0].trim().toLowerCase(Locale.ROOT);
            if (!mime.startsWith("image/")) mime = "image/png";
            String dataUrl = "data:" + mime + ";base64," + Base64.getEncoder().encodeToString(bytes);
            if (dataUrl.length() > MAX_REFERENCE_DATA_URL_CHARS) {
                log.warn("template reference data URL too large: {} chars url={}", dataUrl.length(), preview(url, 160));
                return null;
            }
            return dataUrl;
        } catch (Exception e) {
            log.warn("template reference fetch failed url={}: {}", preview(url, 160), e.getMessage());
            return null;
        }
    }

    private String loadLocalTemplateReference(String name) {
        try {
            String fileName = name == null ? "" : name.trim();
            if (!fileName.matches("[A-Za-z0-9._-]{1,160}") || fileName.contains("..")) {
                log.warn("local template reference rejected: {}", preview(fileName, 120));
                return null;
            }
            Path root = Path.of("image-prompt-reference-assets").toAbsolutePath().normalize();
            Path file = root.resolve(fileName).normalize();
            if (!file.startsWith(root) || !Files.isRegularFile(file)) {
                log.warn("local template reference not found: {}", fileName);
                return null;
            }
            long size = Files.size(file);
            if (size <= 0 || size > MAX_TEMPLATE_REFERENCE_BYTES) {
                log.warn("local template reference size invalid: {} bytes file={}", size, fileName);
                return null;
            }
            byte[] bytes = Files.readAllBytes(file);
            String lower = fileName.toLowerCase(Locale.ROOT);
            String mime = lower.endsWith(".png") ? "image/png"
                    : lower.endsWith(".webp") ? "image/webp" : "image/jpeg";
            String dataUrl = "data:" + mime + ";base64," + Base64.getEncoder().encodeToString(bytes);
            if (dataUrl.length() > MAX_REFERENCE_DATA_URL_CHARS) {
                log.warn("local template reference data URL too large: {} chars file={}", dataUrl.length(), fileName);
                return null;
            }
            return dataUrl;
        } catch (Exception e) {
            log.warn("local template reference load failed ({}): {}", name, e.getMessage());
            return null;
        }
    }

    private boolean isAllowedTemplateReferenceUri(URI uri) {
        if (uri == null || uri.getHost() == null || !"https".equalsIgnoreCase(uri.getScheme())) return false;
        String host = uri.getHost().toLowerCase(Locale.ROOT);
        return host.equals("github.com")
                || host.endsWith(".githubusercontent.com")
                || host.equals("cms-assets.youmind.com")
                || host.equals("pbs.twimg.com")
                || host.endsWith(".twimg.com");
    }

    private String resolveGenerationsUrl(String baseUrl) {
        String normalized = baseUrl == null || baseUrl.isBlank()
                ? "https://api.openai.com/v1"
                : baseUrl.trim();
        while (normalized.endsWith("/")) {
            normalized = normalized.substring(0, normalized.length() - 1);
        }
        if (normalized.endsWith("/images/generations")) {
            return normalized;
        }
        return normalized + "/images/generations";
    }

    private String resolveEditsUrl(String baseUrl) {
        String normalized = baseUrl == null || baseUrl.isBlank()
                ? "https://api.openai.com/v1"
                : baseUrl.trim();
        while (normalized.endsWith("/")) {
            normalized = normalized.substring(0, normalized.length() - 1);
        }
        if (normalized.endsWith("/images/edits")) {
            return normalized;
        }
        if (normalized.endsWith("/images/generations")) {
            return normalized.substring(0, normalized.length() - "generations".length()) + "edits";
        }
        return normalized + "/images/edits";
    }

    private String normalizeReferenceImage(String value) {
        String reference = value == null ? "" : value.trim();
        if (reference.isBlank()) {
            return null;
        }
        if (reference.startsWith("[data image omitted") || reference.startsWith("[base64 image omitted")) {
            throw new ImageGenerationException("上一轮图片数据未保存，无法作为参考图，请重新生成上一轮图片或改用文字描述。");
        }
        String localGenerated = generatedImageDataUrl(reference);
        if (localGenerated != null) {
            return localGenerated;
        }
        if (reference.startsWith("data:image/")) {
            if (!reference.contains(";base64,")) {
                throw new ImageGenerationException("参考图 data URL 缺少 base64 数据");
            }
            if (reference.length() > MAX_REFERENCE_DATA_URL_CHARS) {
                throw new ImageGenerationException("参考图超过上游 20MB data URL 限制");
            }
            return reference;
        }
        if (isRemoteHttpUrl(reference)) {
            return reference;
        }
        String compact = reference.replaceAll("\\s+", "");
        if (!compact.isBlank() && compact.matches("^[A-Za-z0-9+/=]+$")) {
            if (compact.length() > MAX_REFERENCE_DATA_URL_CHARS) {
                throw new ImageGenerationException("参考图超过上游 20MB data URL 限制");
            }
            return "data:image/png;base64," + compact;
        }
        throw new ImageGenerationException("参考图格式不支持，请传 data URL、http(s) URL 或 Base64");
    }

    /**
     * 生成图片改为落盘文件后，历史记录里是 /api/images/generated/<name>。
     * 继续精调时后端直接读本地文件转成 data URL，避免让上游再下载一次。
     */
    private String generatedImageDataUrl(String reference) {
        String name = generatedImageName(reference);
        if (name == null) return null;
        Path file = generatedImageStore.resolve(name);
        if (file == null) return null;
        try {
            if (Files.size(file) > MAX_REFERENCE_DATA_URL_CHARS) {
                throw new ImageGenerationException("参考图超过上游 20MB 限制");
            }
            byte[] bytes = Files.readAllBytes(file);
            String mime = generatedImageStore.mimeType(name);
            return "data:" + mime + ";base64," + Base64.getEncoder().encodeToString(bytes);
        } catch (IOException e) {
            log.warn("Failed to read generated image reference {}", name, e);
            return null;
        }
    }

    private String generatedImageName(String reference) {
        String value = reference == null ? "" : reference.trim();
        if (value.isBlank()) return null;
        String path;
        try {
            path = URI.create(value).getPath();
        } catch (Exception e) {
            path = value;
        }
        if (path == null) return null;
        String marker = "/api/images/generated/";
        int index = path.indexOf(marker);
        if (index < 0) return null;
        String name = path.substring(index + marker.length());
        int query = name.indexOf('?');
        if (query >= 0) name = name.substring(0, query);
        return name.isBlank() ? null : name;
    }

    private List<ImageGenerationResponse.ImageItem> persistImages(List<ImageGenerationResponse.ImageItem> images) {
        List<ImageGenerationResponse.ImageItem> stored = new ArrayList<>();
        for (ImageGenerationResponse.ImageItem item : images) {
            if (item == null) continue;
            String url = generatedImageStore.store(item.getUrl(), item.getMimeType());
            ImageGenerationResponse.ImageItem next = new ImageGenerationResponse.ImageItem(
                    url,
                    item.getMimeType(),
                    item.getRevisedPrompt());
            stored.add(next);
        }
        return stored;
    }

    private String normalizeDefault(String value, String fallback) {
        String normalized = value == null ? "" : value.trim();
        return normalized.isBlank() ? fallback : normalized;
    }

    /**
     * 上游 quality 只接受 auto/low/medium/high/xhigh/max（gpt-image-2.6）。
     * 非法值会被上游直接 400，这里统一回落默认档位（xhigh）。
     */
    private String normalizeQuality(String value) {
        String normalized = value == null ? "" : value.trim().toLowerCase(Locale.ROOT);
        if (VALID_QUALITIES.contains(normalized)) {
            return normalized;
        }
        return defaultQuality;
    }

    /**
     * 上游 resolution 只接受 1k/2k/4k；size 为精确像素时上游会忽略该字段。
     * 留空时不传，由上游按默认 1k 处理。
     */
    private String normalizeResolution(String value) {
        String normalized = value == null ? "" : value.trim().toLowerCase();
        if (normalized.isBlank()) {
            return "";
        }
        return VALID_RESOLUTIONS.contains(normalized) ? normalized : defaultResolution;
    }

    private int normalizeImageCount(Integer count) {
        if (count == null) {
            return 1;
        }
        return Math.max(1, Math.min(4, count));
    }

    private boolean supportsResponseFormat(String model) {
        String value = model == null ? "" : model.trim().toLowerCase();
        return value.startsWith("dall-e-") || value.startsWith("dalle-");
    }

    private List<ImageGenerationResponse.ImageItem> parseImages(JSONObject body) {
        if (body == null) {
            return List.of();
        }

        List<ImageGenerationResponse.ImageItem> images = new ArrayList<>();
        collectImageItem(images, body);
        JSONArray data = body.getJSONArray("data");
        if (data == null) {
            data = body.getJSONArray("images");
        }
        if (data == null) {
            JSONObject output = body.getJSONObject("output");
            if (output != null) {
                collectImageItem(images, output);
                JSONArray outputData = output.getJSONArray("data");
                if (outputData != null) {
                    data = outputData;
                }
            }
        }
        if (data == null) {
            return images;
        }

        for (int i = 0; i < data.size(); i++) {
            JSONObject item = data.getJSONObject(i);
            if (item == null) {
                continue;
            }
            collectImageItem(images, item);
        }
        return images;
    }

    private void collectImageItem(List<ImageGenerationResponse.ImageItem> images, JSONObject item) {
        String url = firstNonBlank(
                item.getString("url"),
                item.getString("image_url"),
                item.getString("imageUrl"),
                item.getString("public_url"),
                item.getString("publicUrl"));
        String b64 = firstNonBlank(
                item.getString("b64_json"),
                item.getString("base64"),
                item.getString("image_base64"),
                item.getString("imageBase64"));
        String mimeType = normalizeDefault(firstNonBlank(item.getString("mime_type"), item.getString("mimeType")), "image/png");
        if ((url == null || url.isBlank()) && b64 != null && !b64.isBlank()) {
            url = b64.startsWith("data:") ? b64 : "data:" + mimeType + ";base64," + b64;
        }
        if (url == null || url.isBlank()) {
            return;
        }
        DisplayImage displayImage = toDisplayableImage(url, mimeType);
        images.add(new ImageGenerationResponse.ImageItem(
                displayImage.url(),
                displayImage.mimeType(),
                firstNonBlank(item.getString("revised_prompt"), item.getString("revisedPrompt"))
        ));
    }

    private DisplayImage toDisplayableImage(String url, String mimeType) {
        if (!isRemoteHttpUrl(url)) {
            return new DisplayImage(url, mimeType);
        }

        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(60))
                    .GET()
                    .build();
            HttpResponse<byte[]> response = httpClient.send(request, HttpResponse.BodyHandlers.ofByteArray());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.warn("Generated image download returned {} for {}", response.statusCode(), url);
                return new DisplayImage(url, mimeType);
            }

            byte[] bytes = response.body();
            if (bytes == null || bytes.length == 0 || bytes.length > MAX_INLINE_IMAGE_BYTES) {
                log.warn("Generated image download size is not inlineable: {} bytes", bytes == null ? 0 : bytes.length);
                return new DisplayImage(url, mimeType);
            }

            String responseMimeType = response.headers()
                    .firstValue("content-type")
                    .map(this::normalizeMimeType)
                    .filter(value -> value.startsWith("image/"))
                    .orElse(normalizeDefault(mimeType, "image/png"));
            String inlineUrl = "data:" + responseMimeType + ";base64," + Base64.getEncoder().encodeToString(bytes);
            return new DisplayImage(inlineUrl, responseMimeType);
        } catch (Exception e) {
            log.warn("Failed to inline generated image URL: {}", url, e);
            return new DisplayImage(url, mimeType);
        }
    }

    private boolean isRemoteHttpUrl(String value) {
        String text = value == null ? "" : value.trim().toLowerCase();
        return text.startsWith("http://") || text.startsWith("https://");
    }

    private String normalizeMimeType(String value) {
        String text = value == null ? "" : value.trim();
        int separator = text.indexOf(';');
        if (separator >= 0) {
            text = text.substring(0, separator).trim();
        }
        return text.isBlank() ? "image/png" : text;
    }

    private String firstNonBlank(String... values) {
        for (String value : values) {
            if (value != null && !value.isBlank()) {
                return value;
            }
        }
        return "";
    }

    private String preview(String value, int max) {
        String text = value == null ? "" : value;
        return text.length() <= max ? text : text.substring(0, max) + "...";
    }

    private String imageApiErrorMessage(String responseBody) {
        if (responseBody == null || responseBody.isBlank()) {
            return "";
        }
        try {
            JSONObject body = JSON.parseObject(responseBody);
            JSONObject error = body.getJSONObject("error");
            String message = error != null ? error.getString("message") : body.getString("message");
            return message == null || message.isBlank() ? "" : " - " + preview(message, 300);
        } catch (Exception ignored) {
            return " - " + preview(responseBody, 300);
        }
    }

    private record DisplayImage(String url, String mimeType) {
    }
}
