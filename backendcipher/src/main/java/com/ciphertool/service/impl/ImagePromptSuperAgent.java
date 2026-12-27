package com.ciphertool.service.impl;

import com.alibaba.fastjson2.JSONArray;
import com.alibaba.fastjson2.JSONObject;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;

/**
 * 作图模式提示词 super-agent：复用工程模式的 headless DSH agent 与本地提示词库，
 * 由 super-agent 识别用户输入、检索/选取提示词模板并生成最终扩写提示词。
 *
 * <p>每次调用启动一个独立、无状态的 Node Worker（run-image-prompt-agent.js），
 * 在临时工作区里运行 DSH headless agent；失败、超时或未启用时返回 null，
 * 由 {@link ImagePromptEnhancer} 回退到原来的 LLM 扩写。</p>
 */
@Slf4j
@Service
public class ImagePromptSuperAgent {

    private final Path backendRoot;
    private final Path scriptPath;
    private final Path libraryFile;
    private final Path workDir;
    private final Path dshBin;
    private final Path dshHome;
    private final Path venvBin;
    private final Path nodeBinary;
    private final String model;
    private final String baseUrl;
    private final String apiKey;
    private final String unavailableReason;
    private final boolean enabled;
    private final long timeoutSeconds;
    private final Semaphore permits = new Semaphore(2);

    public ImagePromptSuperAgent(
            @Value("${image.prompt-super-agent:false}") String enabled,
            @Value("${image.prompt-super-agent-timeout-seconds:120}") String timeoutSeconds,
            @Value("${image.prompt-super-agent-script:agentworker/run-image-prompt-agent.js}") String script,
            @Value("${image.prompt-super-agent-library-file:image-prompt-library.json}") String libraryFile,
            @Value("${image.prompt-super-agent-work-dir:image-prompt-agent-runs}") String workDir,
            @Value("${agent.engineering.dsh-bin:agentworker/runtime/dsh/lib/node_modules/@deepseek-ai/dsh/lib/bin.js}") String dshBin,
            @Value("${agent.engineering.dsh-home:agentworker/runtime/dsh-home}") String dshHome,
            @Value("${agent.engineering.venv-bin:agentworker/runtime/venv/bin}") String venvBin,
            @Value("${agent.engineering.model:deepseek-flash}") String model,
            @Value("${agent.engineering.base-url:}") String baseUrl,
            @Value("${agent.worker.node:}") String nodePath,
            @Value("${llm.api-key:}") String apiKey) {
        this.backendRoot = Path.of("").toAbsolutePath().normalize();
        this.scriptPath = resolvePath(script);
        this.libraryFile = resolvePath(libraryFile);
        this.workDir = resolvePath(workDir);
        this.dshBin = resolvePath(dshBin);
        this.dshHome = resolvePath(dshHome);
        this.venvBin = resolvePath(venvBin);
        this.nodeBinary = resolveNodeBinary(nodePath);
        this.model = model == null ? "" : model.trim();
        this.baseUrl = baseUrl == null ? "" : baseUrl.trim();
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.enabled = parseBoolean(enabled, false);
        this.timeoutSeconds = Math.max(15, Math.min(300, parseLong(timeoutSeconds, 120)));
        String reason = null;
        if (!this.enabled) {
            reason = "disabled";
        } else if (this.apiKey.isBlank()) {
            reason = "llm.api-key is not configured";
        } else if (!Files.isRegularFile(this.scriptPath)) {
            reason = "worker script not found: " + this.scriptPath;
        } else if (!Files.isRegularFile(this.libraryFile)) {
            reason = "prompt library not found: " + this.libraryFile;
        } else if (!Files.isRegularFile(this.dshBin)) {
            reason = "headless DSH not found: " + this.dshBin;
        } else if (!Files.isDirectory(this.dshHome.resolve("profiles").resolve("headless"))) {
            reason = "headless DSH profile not found: " + this.dshHome;
        }
        this.unavailableReason = reason;
        if (this.enabled && reason != null) {
            log.warn("image prompt super-agent unavailable ({}); LLM enhancement will be used", reason);
        } else if (this.enabled) {
            log.info("image prompt super-agent enabled: script={} library={} timeout={}s", this.scriptPath, this.libraryFile, this.timeoutSeconds);
        }
    }

    public boolean isEnabled() {
        return enabled && unavailableReason == null;
    }

    /**
     * 调用 super-agent 生成最终提示词、选中的模板 id 与模板参考图。失败返回 null，由调用方回退 LLM 扩写。
     */
    public Expansion expand(String userPrompt) {
        String prompt = userPrompt == null ? "" : userPrompt.trim();
        if (!isEnabled() || prompt.isBlank()) return null;
        if (!acquirePermit()) {
            log.warn("image prompt super-agent busy; falling back to LLM enhancement");
            return null;
        }
        long startedAt = System.currentTimeMillis();
        Path tempDir = null;
        try {
            tempDir = Files.createTempDirectory("image-prompt-agent-");
            Path requestFile = tempDir.resolve("request.json");
            Path stdoutFile = tempDir.resolve("stdout.txt");
            Path stderrFile = tempDir.resolve("stderr.txt");
            JSONObject request = new JSONObject();
            request.put("prompt", prompt);
            request.put("timeoutMs", timeoutSeconds * 1000L);
            request.put("structured", true);
            Files.writeString(requestFile, request.toJSONString(), StandardCharsets.UTF_8);

            List<String> command = new ArrayList<>();
            command.add(nodeBinary.toString());
            command.add(scriptPath.toString());
            command.add(requestFile.toString());
            ProcessBuilder builder = new ProcessBuilder(command);
            builder.directory(backendRoot.toFile());
            builder.redirectOutput(stdoutFile.toFile());
            builder.redirectError(stderrFile.toFile());
            var env = builder.environment();
            env.clear();
            String nodeDir = nodeBinary.getParent() == null ? "" : nodeBinary.getParent().toString();
            env.put("PATH", (nodeDir.isBlank() ? "" : nodeDir + ":") + "/usr/local/bin:/usr/bin:/bin");
            env.put("HOME", tempDir.toString());
            env.put("TMPDIR", tempDir.toString());
            env.put("LANG", "C.UTF-8");
            env.put("LC_ALL", "C.UTF-8");
            env.put("TZ", "Asia/Hong_Kong");
            env.put("NODE_ENV", "production");
            env.put("DEEPSEEK_API_KEY", apiKey);
            env.put("DEEPSEEK_MODEL", model);
            env.put("IMAGE_PROMPT_DSH_BIN", dshBin.toString());
            env.put("IMAGE_PROMPT_DSH_HOME", dshHome.toString());
            env.put("IMAGE_PROMPT_VENV_BIN", venvBin.toString());
            env.put("IMAGE_PROMPT_LIBRARY_FILE", libraryFile.toString());
            env.put("IMAGE_PROMPT_AGENT_WORK_DIR", workDir.toString());
            env.put("IMAGE_PROMPT_MODEL", model);
            if (!baseUrl.isBlank()) env.put("IMAGE_PROMPT_DSH_BASE_URL", baseUrl);

            Process process = builder.start();
            boolean finished = process.waitFor(timeoutSeconds + 20, TimeUnit.SECONDS);
            if (!finished) {
                process.destroy();
                if (!process.waitFor(2, TimeUnit.SECONDS)) {
                    process.destroyForcibly();
                }
                log.warn("image prompt super-agent timed out after {}s; falling back to LLM enhancement", timeoutSeconds);
                return null;
            }
            int exit = process.exitValue();
            if (exit != 0) {
                log.warn("image prompt super-agent failed (exit={}): {}", exit, preview(sanitize(readText(stderrFile)), 400));
                return null;
            }
            String output = readText(stdoutFile).trim();
            Expansion expansion = parseExpansion(output);
            if (expansion == null || expansion.getPrompt().isBlank()) {
                log.warn("image prompt super-agent returned empty output; falling back to LLM enhancement");
                return null;
            }
            log.info("image prompt super-agent expanded chars={}->{} templates={} refs={} in {}ms",
                    prompt.length(), expansion.getPrompt().length(), expansion.getTemplateIds().size(),
                    expansion.getReferenceImageUrls().size(), System.currentTimeMillis() - startedAt);
            return expansion;
        } catch (Exception e) {
            log.warn("image prompt super-agent failed ({}), falling back to LLM enhancement", rootMessage(e));
            return null;
        } finally {
            permits.release();
            deleteQuietly(tempDir);
        }
    }

    private Expansion parseExpansion(String raw) {
        String text = stripCodeFence(raw);
        if (text.isBlank()) return null;
        String promptText = text;
        List<String> templateIds = new ArrayList<>();
        List<String> referenceUrls = new ArrayList<>();
        if (text.startsWith("{")) {
            try {
                JSONObject object = JSONObject.parseObject(text);
                if (object != null && object.getString("prompt") != null) {
                    promptText = object.getString("prompt").trim();
                    JSONArray ids = object.getJSONArray("templateIds");
                    if (ids != null) {
                        for (int i = 0; i < ids.size() && templateIds.size() < 5; i++) {
                            String id = ids.getString(i);
                            if (id != null && !id.isBlank() && !templateIds.contains(id.trim())) {
                                templateIds.add(id.trim());
                            }
                        }
                    }
                    JSONArray urls = object.getJSONArray("referenceImageUrls");
                    if (urls != null) {
                        for (int i = 0; i < urls.size() && referenceUrls.size() < 5; i++) {
                            String url = urls.getString(i);
                            if (url != null && isAllowedReferenceUrl(url.trim()) && !referenceUrls.contains(url.trim())) {
                                referenceUrls.add(url.trim());
                            }
                        }
                    }
                }
            } catch (Exception ignored) {
                // 兼容旧版纯文本输出：解析失败时把整段输出当作提示词。
            }
        }
        if (promptText == null || promptText.isBlank()) return null;
        return new Expansion(promptText, referenceUrls, templateIds);
    }

    public static class Expansion {
        private final String prompt;
        private final List<String> referenceImageUrls;
        private final List<String> templateIds;

        public Expansion(String prompt, List<String> referenceImageUrls, List<String> templateIds) {
            this.prompt = prompt == null ? "" : prompt;
            this.referenceImageUrls = referenceImageUrls == null ? List.of() : List.copyOf(referenceImageUrls);
            this.templateIds = templateIds == null ? List.of() : List.copyOf(templateIds);
        }

        public String getPrompt() {
            return prompt;
        }

        public List<String> getReferenceImageUrls() {
            return referenceImageUrls;
        }

        public List<String> getTemplateIds() {
            return templateIds;
        }
    }

    private boolean isAllowedReferenceUrl(String value) {
        if (value.startsWith("local:")) {
            return value.substring(6).matches("[A-Za-z0-9._-]{1,160}") && !value.contains("..");
        }
        try {
            URI uri = URI.create(value);
            if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null) return false;
            String host = uri.getHost().toLowerCase(Locale.ROOT);
            return host.equals("github.com")
                    || host.endsWith(".githubusercontent.com")
                    || host.equals("cms-assets.youmind.com")
                    || host.equals("pbs.twimg.com")
                    || host.endsWith(".twimg.com");
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean acquirePermit() {
        try {
            return permits.tryAcquire(2, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    private Path resolvePath(String value) {
        String raw = value == null ? "" : value.trim();
        if (raw.isEmpty()) return backendRoot;
        Path path = Path.of(raw);
        return (path.isAbsolute() ? path : backendRoot.resolve(path)).normalize();
    }

    private Path resolveNodeBinary(String configured) {
        String value = configured == null ? "" : configured.trim();
        if (!value.isEmpty()) return Path.of(value);
        for (String candidate : List.of(
                "/srv/wxbot/tools/node-v22.20.0-linux-x64/bin/node",
                "/usr/local/bin/node",
                "/usr/bin/node")) {
            Path path = Path.of(candidate);
            if (Files.isRegularFile(path) && Files.isExecutable(path)) return path;
        }
        return Path.of("node");
    }

    private String readText(Path file) {
        try {
            return Files.exists(file) ? Files.readString(file, StandardCharsets.UTF_8) : "";
        } catch (IOException e) {
            return "";
        }
    }

    private String stripCodeFence(String value) {
        String text = value == null ? "" : value.trim();
        if (text.startsWith("```")) {
            int firstLineEnd = text.indexOf('\n');
            if (firstLineEnd >= 0) text = text.substring(firstLineEnd + 1);
            if (text.endsWith("```")) text = text.substring(0, text.length() - 3);
            text = text.trim();
        }
        return text;
    }

    private void deleteQuietly(Path dir) {
        if (dir == null) return;
        try (Stream<Path> paths = Files.walk(dir)) {
            paths.sorted(Comparator.reverseOrder()).forEach(path -> {
                try {
                    Files.deleteIfExists(path);
                } catch (IOException ignored) {
                }
            });
        } catch (IOException ignored) {
        }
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

    private static long parseLong(String value, long fallback) {
        try {
            return Long.parseLong(value == null ? "" : value.trim());
        } catch (Exception e) {
            return fallback;
        }
    }

    private static String rootMessage(Throwable error) {
        Throwable current = error;
        while (current.getCause() != null && current.getCause() != current) current = current.getCause();
        return current.getMessage() == null ? current.getClass().getSimpleName() : current.getMessage();
    }

    private static String sanitize(String text) {
        if (text == null) return "";
        return text.replaceAll("(?i)\\bsk-[A-Za-z0-9_\\-]{6,}", "sk-****");
    }

    private static String preview(String text, int max) {
        String value = sanitize(text).replaceAll("\\s+", " ").trim();
        return value.length() <= max ? value : value.substring(0, max) + "...";
    }
}
