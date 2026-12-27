package com.ciphertool.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 工程模式 super-agent 主控评估器（Orchestrator / Eval）。
 *
 * <p>每条工程模式用户消息（Trigger）进入执行前，先由这里根据当前消息、最近对话上下文和
 * 该账号已有工单摘要做一个决策：</p>
 * <ul>
 *   <li>{@code continue}：延续某个已有工单（跨轮次、跨对话均可），复用该工单的工作区与 DSH 会话；</li>
 *   <li>{@code new}：与已有工单无关的新任务，新建工单与独立工作区；</li>
 *   <li>{@code ignore}：纯确认/感谢/闲聊，没有需要工程执行的意图，不建工单。</li>
 * </ul>
 *
 * <p>评估使用站点已有的 OpenAI 兼容模型配置（{@code llm.*}），一次短 JSON 调用；模型不可用时
 * 回落到保守的启发式规则，保证工程任务入口始终可用。</p>
 */
@Slf4j
@Service
public class EngineeringOrchestrator {

    public static final String ACTION_CONTINUE = "continue";
    public static final String ACTION_NEW = "new";
    public static final String ACTION_IGNORE = "ignore";

    private static final DateTimeFormatter TIME_FORMAT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm")
            .withZone(ZoneId.of("Asia/Hong_Kong"));

    private static final Pattern SOCIAL_ONLY = Pattern.compile(
            "^\\s*(好的?|好滴|好嘞|谢谢|感谢|谢啦|多谢|嗯+|哦+|噢+|ok|okay|收到|行|可以|哈哈+|你好|您好|嗨|hi|hello|在吗|辛苦了|thanks?( you)?|thx|🙏|[!！。.,，~～、\\s])+$",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern TICKET_ID = Pattern.compile("tkt_[A-Za-z0-9_-]{4,}");
    private static final Pattern CONTINUE_CUE = Pattern.compile(
            "(继续|接着|再接|再改|再调整|再优化|改一下|改改|改成|改为|修改|补充|完善|细化|修复|报错|出错|刚才|上面|前面|这个|这份|这张|那个|那份|那张|第[一二三四五六七八九十百0-9]+[页章条项]|导出|下载|打包|重新导出|加个|加上)");

    private final ObjectMapper objectMapper;
    private final String apiKey;
    private final String apiUrl;
    private final String model;
    private final boolean enabled;
    private final long timeoutMs;

    public EngineeringOrchestrator(
            ObjectMapper objectMapper,
            @Value("${llm.api-key:}") String apiKey,
            @Value("${llm.base-url:https://api.deepseek.com/v1}") String baseUrl,
            @Value("${llm.model:deepseek-flash}") String defaultModel,
            @Value("${agent.engineering.orchestrator.model:}") String orchestratorModel,
            @Value("${agent.engineering.orchestrator.enabled:true}") boolean enabled,
            @Value("${agent.engineering.orchestrator.timeout-ms:20000}") long timeoutMs) {
        this.objectMapper = objectMapper;
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.apiUrl = resolveChatCompletionsUrl(baseUrl);
        String configured = orchestratorModel == null ? "" : orchestratorModel.trim();
        if (configured.isEmpty()) configured = defaultModel == null || defaultModel.isBlank() ? "deepseek-flash" : defaultModel.trim();
        this.model = configured;
        this.enabled = enabled;
        this.timeoutMs = Math.max(3000L, timeoutMs);
    }

    private String resolveChatCompletionsUrl(String baseUrl) {
        String normalized = baseUrl == null || baseUrl.isBlank() ? "https://api.deepseek.com/v1" : baseUrl.trim();
        while (normalized.endsWith("/")) {
            normalized = normalized.substring(0, normalized.length() - 1);
        }
        if (normalized.endsWith("/chat/completions")) return normalized;
        return normalized + "/chat/completions";
    }

    public static final class TicketOption {
        public String id = "";
        public String title = "";
        public String objective = "";
        public String status = "";
        public String lastOutcome = "";
        public String originChatId = "";
        public long updatedAt;
        public String preview = "";
        public String summary = "";
        public boolean currentChat;
    }

    public static final class HistoryMessage {
        public String role = "";
        public String content = "";
    }

    public static final class Assessment {
        public String action = ACTION_NEW;
        public String ticketId = "";
        public String title = "";
        public String objective = "";
        public String reason = "";
        public String reply = "";
        public String model = "";
        public boolean fallback;

        public Assessment copy() {
            Assessment copy = new Assessment();
            copy.action = action;
            copy.ticketId = ticketId;
            copy.title = title;
            copy.objective = objective;
            copy.reason = reason;
            copy.reply = reply;
            copy.model = model;
            copy.fallback = fallback;
            return copy;
        }
    }

    /**
     * 主控评估入口：优先调用模型，失败或未配置时回落到启发式规则；不会抛出异常。
     */
    public Assessment assess(String userMessage,
                             String attachmentContext,
                             String taskType,
                             String currentChatId,
                             List<HistoryMessage> messages,
                             List<TicketOption> options) {
        String message = trimTo(userMessage == null ? "" : userMessage.trim(), 12000);
        if (message.isEmpty()) {
            Assessment result = new Assessment();
            result.action = ACTION_IGNORE;
            result.reply = "没有收到工程任务内容。";
            result.reason = "空消息";
            result.model = model;
            return result;
        }
        if (!enabled || apiKey.isEmpty()) {
            return fallback(message, currentChatId, options, enabled ? "评估模型密钥未配置" : "主控评估已关闭");
        }
        try {
            String systemPrompt = buildSystemPrompt();
            String userPrompt = buildUserPrompt(message, attachmentContext, taskType, currentChatId, messages, options);
            Assessment raw = requestAssessment(systemPrompt, userPrompt);
            Assessment validated = validate(raw, message, options);
            if (validated != null) return validated;
            return fallback(message, currentChatId, options, "评估结果无效");
        } catch (Exception e) {
            log.warn("Engineering orchestrator assessment failed ({}): {}", model, rootMessage(e));
            return fallback(message, currentChatId, options, "评估模型调用失败");
        }
    }

    /**
     * 保守的启发式兜底：仅明确的社交消息忽略、明确的延续线索沿用同对话最近工单，其余新建工单。
     */
    public Assessment fallback(String userMessage, String currentChatId, List<TicketOption> options, String reason) {
        String message = trimTo(userMessage == null ? "" : userMessage.trim(), 12000);
        Assessment result = new Assessment();
        result.fallback = true;
        result.model = model;
        result.reason = reason == null || reason.isBlank() ? "启发式规则" : reason;
        if (message.isEmpty()) {
            result.action = ACTION_IGNORE;
            result.reply = "没有收到工程任务内容。";
            return result;
        }
        if (message.length() <= 20 && SOCIAL_ONLY.matcher(message).matches()) {
            result.action = ACTION_IGNORE;
            result.reply = "收到，有需要继续处理的工程任务随时告诉我。";
            result.reason = (result.reason + "；" + "纯社交/确认消息").trim();
            return result;
        }
        List<TicketOption> safeOptions = options == null ? List.of() : options;
        Matcher matcher = TICKET_ID.matcher(message);
        while (matcher.find()) {
            TicketOption explicit = findTicket(safeOptions, matcher.group());
            if (explicit != null) {
                result.action = ACTION_CONTINUE;
                result.ticketId = explicit.id;
                result.title = explicit.title;
                result.objective = explicit.objective;
                result.reason = result.reason + "；消息中明确指定了工单";
                return result;
            }
        }
        for (TicketOption option : safeOptions) {
            String title = option.title == null ? "" : option.title.trim();
            if (title.length() >= 3 && message.contains(title)) {
                result.action = ACTION_CONTINUE;
                result.ticketId = option.id;
                result.title = option.title;
                result.objective = option.objective;
                result.reason = result.reason + "；消息提到工单标题";
                return result;
            }
        }
        if (CONTINUE_CUE.matcher(message).find()) {
            TicketOption recentInChat = null;
            for (TicketOption option : safeOptions) {
                if (!option.currentChat) continue;
                if (recentInChat == null || option.updatedAt > recentInChat.updatedAt) recentInChat = option;
            }
            if (recentInChat != null) {
                result.action = ACTION_CONTINUE;
                result.ticketId = recentInChat.id;
                result.title = recentInChat.title;
                result.objective = recentInChat.objective;
                result.reason = result.reason + "；同对话延续线索";
                return result;
            }
        }
        result.action = ACTION_NEW;
        result.title = fallbackTitle(message);
        result.objective = trimTo(message.replaceAll("\\s+", " "), 500);
        return result;
    }

    /**
     * 直接新建独立工单（不调用模型、不查看已有工单）：用于群内一次性工程任务或明确的全新请求。
     */
    public Assessment newTask(String userMessage, String reason) {
        String message = trimTo(userMessage == null ? "" : userMessage.trim(), 12000);
        Assessment result = new Assessment();
        result.action = ACTION_NEW;
        result.title = fallbackTitle(message);
        result.objective = trimTo(message.replaceAll("\\s+", " "), 500);
        result.reason = reason == null || reason.isBlank() ? "新建独立工单" : reason;
        result.model = model;
        result.fallback = true;
        return result;
    }

    private String buildSystemPrompt() {
        return String.join("\n",
                "你是「工程模式」的 super-agent 主控评估器（Orchestrator），负责在任务执行前做建单/延续/忽略决策。",
                "输入包含：当前用户消息、附件上下文、最近对话消息、该账号已有工程工单摘要。",
                "请判断当前消息应执行哪种 action：",
                "- continue：延续某个已有工单。适用于：对同一项目/文档/表格/代码/设计的修改、补充、追问、报错修复、继续未完成进度；同一对话里紧接上一轮结果的调整；或跨对话明确指向某个已有项目/工单/交付物。必须给出已有列表中的 ticketId。",
                "- new：与所有已有工单无关的新任务、新项目、新问题；或用户明确要求重新做/另起一个新任务。",
                "- ignore：纯社交/确认/感谢/问候或没有实质内容的闲聊；凡是需要回答、查询、解释、建议或执行任务的，都不要 ignore。ignore 必须非常保守，有疑问时不要忽略。",
                "判定规则：",
                "1. 同一对话里的后续修改、补充、报错修复优先 continue 到该对话最近的相关工单，不要每句话都新建工单。",
                "2. 跨对话延续仅当消息明确提到该项目/工单/交付物，或内容与某已有工单高度一致时才 continue；只是主题相似时倾向 new。",
                "3. ticketId 只能来自给定工单列表，不能编造；action=continue 时 ticketId 必填。",
                "4. action=new 时给出简短中文标题 title（2-18 个字，概括任务）和一句话 objective（要完成或回答什么）。",
                "5. action=ignore 时给出简短自然的中文回复 reply。",
                "只输出一个 JSON 对象，不要输出 Markdown 代码块或任何解释文字。",
                "格式：{\"action\":\"continue|new|ignore\",\"ticketId\":\"\",\"title\":\"\",\"objective\":\"\",\"reason\":\"简短判断依据\",\"reply\":\"\"}");
    }

    private String buildUserPrompt(String message,
                                   String attachmentContext,
                                   String taskType,
                                   String currentChatId,
                                   List<HistoryMessage> messages,
                                   List<TicketOption> options) {
        StringBuilder sb = new StringBuilder();
        sb.append("当前时间（Asia/Hong_Kong）：").append(TIME_FORMAT.format(Instant.now())).append('\n');
        sb.append("当前对话：").append(currentChatId == null ? "" : currentChatId).append('\n');
        if (taskType != null && !taskType.isBlank()) sb.append("前端任务类型提示：").append(taskType).append('\n');
        sb.append("\n【当前用户消息】\n").append(message).append('\n');
        String attachment = trimTo(attachmentContext == null ? "" : attachmentContext.trim(), 3000);
        if (!attachment.isEmpty()) {
            sb.append("\n【附件上下文（截断）】\n").append(attachment).append('\n');
        }
        if (messages != null && !messages.isEmpty()) {
            sb.append("\n【最近对话（从旧到新，可能截断）】\n");
            int start = Math.max(0, messages.size() - 10);
            for (int i = start; i < messages.size(); i++) {
                HistoryMessage item = messages.get(i);
                if (item == null) continue;
                String content = item.content == null ? "" : item.content.replaceAll("\\s+", " ").trim();
                if (content.isEmpty()) continue;
                sb.append("assistant".equalsIgnoreCase(item.role) ? "assistant" : "user")
                        .append(": ").append(trimTo(content, 600)).append('\n');
            }
        }
        sb.append("\n【该账号已有工单（按最近更新排序）】\n");
        if (options == null || options.isEmpty()) {
            sb.append("（暂无已有工单）\n");
        } else {
            int count = 0;
            for (TicketOption option : options) {
                if (count >= 24) break;
                count += 1;
                sb.append("- id=").append(option.id)
                        .append(" | 标题=").append(trimTo(option.title == null ? "" : option.title, 40))
                        .append(" | 状态=").append(statusLabel(option.status))
                        .append(" | 最近结果=").append(outcomeLabel(option.lastOutcome))
                        .append(" | 所属=").append(option.currentChat ? "当前对话" : "其他对话")
                        .append(" | 更新=").append(option.updatedAt > 0 ? TIME_FORMAT.format(Instant.ofEpochMilli(option.updatedAt)) : "")
                        .append('\n');
                if (option.objective != null && !option.objective.isBlank()) {
                    sb.append("  目标：").append(trimTo(option.objective.replaceAll("\\s+", " "), 220)).append('\n');
                }
                if (option.preview != null && !option.preview.isBlank()) {
                    sb.append("  最近用户消息：").append(trimTo(option.preview.replaceAll("\\s+", " "), 220)).append('\n');
                }
                if (option.summary != null && !option.summary.isBlank()) {
                    sb.append("  最近结果摘要：").append(trimTo(option.summary.replaceAll("\\s+", " "), 260)).append('\n');
                }
            }
        }
        sb.append("\n请只输出 JSON 决策。");
        return sb.toString();
    }

    private Assessment requestAssessment(String systemPrompt, String userPrompt) throws Exception {
        ObjectNode body = objectMapper.createObjectNode();
        body.put("model", model);
        body.put("stream", false);
        body.put("temperature", 0);
        body.put("max_tokens", 500);
        ArrayNode messages = body.putArray("messages");
        ObjectNode system = messages.addObject();
        system.put("role", "system");
        system.put("content", systemPrompt);
        ObjectNode user = messages.addObject();
        user.put("role", "user");
        user.put("content", userPrompt);

        HttpClient client = HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(5))
                .build();
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(apiUrl))
                .timeout(Duration.ofMillis(timeoutMs))
                .header("Content-Type", "application/json")
                .header("Authorization", "Bearer " + apiKey)
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(body), StandardCharsets.UTF_8))
                .build();
        HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            throw new IllegalStateException("评估模型 HTTP " + response.statusCode());
        }
        JsonNode root = objectMapper.readTree(response.body());
        String content = root.path("choices").path(0).path("message").path("content").asText("");
        String json = extractJsonObject(content);
        if (json.isEmpty()) throw new IllegalStateException("评估模型未返回 JSON");
        JsonNode parsed = objectMapper.readTree(json);
        Assessment assessment = new Assessment();
        assessment.action = parsed.path("action").asText("").trim().toLowerCase(Locale.ROOT);
        assessment.ticketId = parsed.path("ticketId").asText("").trim();
        assessment.title = parsed.path("title").asText("").trim();
        assessment.objective = parsed.path("objective").asText("").trim();
        assessment.reason = parsed.path("reason").asText("").trim();
        assessment.reply = parsed.path("reply").asText("").trim();
        assessment.model = model;
        return assessment;
    }

    private Assessment validate(Assessment raw, String message, List<TicketOption> options) {
        if (raw == null) return null;
        String action = raw.action == null ? "" : raw.action.trim().toLowerCase(Locale.ROOT);
        List<TicketOption> safeOptions = options == null ? List.of() : options;
        if (ACTION_CONTINUE.equals(action)) {
            TicketOption option = findTicket(safeOptions, raw.ticketId);
            if (option == null) {
                // Some models return the title in ticketId; try one tolerant match before giving up.
                option = findTicketByTitle(safeOptions, raw.ticketId);
            }
            if (option == null) return null;
            Assessment result = raw.copy();
            result.action = ACTION_CONTINUE;
            result.ticketId = option.id;
            result.title = option.title;
            result.objective = option.objective;
            if (result.reason.isBlank()) result.reason = "延续已有工单";
            result.fallback = false;
            return result;
        }
        if (ACTION_NEW.equals(action)) {
            Assessment result = raw.copy();
            result.action = ACTION_NEW;
            result.ticketId = "";
            result.title = sanitizeTitle(result.title, message);
            if (result.objective.isBlank()) result.objective = trimTo(message.replaceAll("\\s+", " "), 500);
            if (result.reason.isBlank()) result.reason = "新建工单";
            result.fallback = false;
            return result;
        }
        if (ACTION_IGNORE.equals(action)) {
            Assessment result = raw.copy();
            result.action = ACTION_IGNORE;
            result.ticketId = "";
            if (result.reply.isBlank()) result.reply = "收到，有需要继续处理的工程任务随时告诉我。";
            if (result.reason.isBlank()) result.reason = "无需执行";
            result.fallback = false;
            return result;
        }
        return null;
    }

    private TicketOption findTicket(List<TicketOption> options, String id) {
        if (id == null || id.isBlank()) return null;
        String target = id.trim();
        for (TicketOption option : options) {
            if (option != null && target.equals(option.id)) return option;
        }
        return null;
    }

    private TicketOption findTicketByTitle(List<TicketOption> options, String text) {
        if (text == null || text.isBlank()) return null;
        String target = text.trim();
        for (TicketOption option : options) {
            if (option != null && option.title != null && target.equals(option.title.trim())) return option;
        }
        return null;
    }

    private String extractJsonObject(String text) {
        if (text == null) return "";
        String raw = text.trim();
        if (raw.startsWith("```")) {
            int firstNewline = raw.indexOf('\n');
            if (firstNewline >= 0) raw = raw.substring(firstNewline + 1);
            int fence = raw.lastIndexOf("```");
            if (fence >= 0) raw = raw.substring(0, fence);
            raw = raw.trim();
        }
        int start = raw.indexOf('{');
        int end = raw.lastIndexOf('}');
        if (start < 0 || end <= start) return "";
        return raw.substring(start, end + 1);
    }

    private String sanitizeTitle(String title, String message) {
        String value = title == null ? "" : title.replaceAll("[\\r\\n]+", " ").replaceAll("^[\"'“”「」]+|[\"'“”「」]+$", "").trim();
        if (value.isEmpty()) value = fallbackTitle(message);
        return value.length() > 28 ? value.substring(0, 28) : value;
    }

    private String fallbackTitle(String message) {
        String text = message == null ? "" : message.replaceAll("\\s+", " ").trim();
        if (text.isEmpty()) return "工程任务";
        String clean = text.replaceAll("^[，。！？,.!?\\s]+", "");
        if (clean.isEmpty()) clean = text;
        return clean.length() > 18 ? clean.substring(0, 18) : clean;
    }

    private String statusLabel(String status) {
        if ("running".equals(status)) return "执行中";
        if ("queued".equals(status)) return "排队中";
        if ("waiting".equals(status)) return "待继续";
        return status == null || status.isBlank() ? "待继续" : status;
    }

    private String outcomeLabel(String outcome) {
        if ("completed".equals(outcome)) return "已完成";
        if ("failed".equals(outcome)) return "失败";
        if ("cancelled".equals(outcome)) return "已取消";
        return "暂无";
    }

    private String trimTo(String value, int max) {
        String text = value == null ? "" : value.trim();
        return text.length() > max ? text.substring(0, max) : text;
    }

    private String rootMessage(Throwable error) {
        Throwable current = error;
        while (current != null && current.getCause() != null && current.getCause() != current) {
            current = current.getCause();
        }
        String message = current == null ? "" : current.getMessage();
        return message == null || message.isBlank()
                ? (error == null ? "未知错误" : error.getClass().getSimpleName())
                : message;
    }
}
