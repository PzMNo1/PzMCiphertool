package com.ciphertool.service.impl;

import com.ciphertool.dto.AgentJobRequest;
import com.ciphertool.dto.ImageGenerationRequest;
import com.ciphertool.dto.ImageGenerationResponse;
import com.ciphertool.dto.VideoGenerationRequest;
import com.ciphertool.dto.VideoGenerationResponse;
import com.ciphertool.service.AgentJobService;
import com.ciphertool.service.GeneratedImageStore;
import com.ciphertool.service.ImageGenerationService;
import com.ciphertool.service.VideoGenerationService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.FileTime;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Consumer;

/**
 * 后台任务实现。
 *
 * <p>磁盘目录即事实来源，进程重启后仍能恢复：</p>
 * <pre>
 * backendcipher/agent-jobs/&lt;jobId&gt;/
 *   job.json      任务元数据（账号、会话、消息、是否已认领），只由 Java 写
 *   payload.json  Agent 运行参数，只在启动 Node 进程前短暂存在
 *   auth.txt      当前会话 Authorization，只在启动 Node 进程前短暂存在
 *   state.json    任务快照：Agent 由 Node 进程写，图片/视频由 Java 写
 *   worker.log    Agent 子进程 stdout/stderr
 * </pre>
 *
 * <p>页面关闭只影响浏览器轮询，不影响这里的任务；重新进入页面后调用
 * {@code /api/agent-jobs/active} 就能拿回所有仍在跑/刚跑完但还没认领的任务。</p>
 */
@Slf4j
@Service
public class AgentJobServiceImpl implements AgentJobService {

    private static final String STATE_VERSION = "agent-job-state-v1";
    private static final Set<String> KINDS = Set.of("agent", "image", "video", "engineering");
    private static final Set<String> TERMINAL = Set.of("completed", "failed", "cancelled");
    private static final DateTimeFormatter ISO = DateTimeFormatter.ISO_LOCAL_DATE_TIME.withZone(ZoneId.systemDefault());
    private static final long MAX_JOB_AGE_MS = 24L * 60 * 60 * 1000;

    private final ObjectMapper objectMapper;
    private final GeneratedImageStore generatedImageStore;
    private final ImageGenerationService imageGenerationService;
    private final VideoGenerationService videoGenerationService;
    private final EngineeringOrchestrator orchestrator;

    private final Path rootDir;
    private final Path ticketsDir;
    private final Path workerScript;
    private final Path engineeringScript;
    private final Path frontendRoot;
    private final String configuredNodePath;
    private final String workerModel;
    private final String engineeringDshBin;
    private final String engineeringDshHome;
    private final Path engineeringProfilePatch;
    private final String engineeringVenvBin;
    private final boolean engineeringSandbox;
    private final Path engineeringSandboxScript;
    private final String engineeringModel;
    private final String engineeringBaseUrl;
    private final String apiBase;
    private final long workerTimeoutMs;
    private final int retentionDays;
    private final int maxJobs;
    private final long staleMillis;
    private final Object engineeringQueueLock = new Object();
    private final Map<String, Object> engineeringIntakeLocks = new ConcurrentHashMap<>();
    private static final java.util.concurrent.atomic.AtomicLong JOB_ORDER = new java.util.concurrent.atomic.AtomicLong();

    private final Map<String, Job> jobs = new ConcurrentHashMap<>();
    private final Map<String, Ticket> tickets = new ConcurrentHashMap<>();
    private final ExecutorService imageExecutor = Executors.newFixedThreadPool(3);
    private final ExecutorService videoExecutor = Executors.newFixedThreadPool(2);
    private final ExecutorService engineeringIntakeExecutor = Executors.newFixedThreadPool(2);
    private final ScheduledExecutorService scheduler = Executors.newScheduledThreadPool(2);

    public AgentJobServiceImpl(
            ObjectMapper objectMapper,
            GeneratedImageStore generatedImageStore,
            ImageGenerationService imageGenerationService,
            VideoGenerationService videoGenerationService,
            EngineeringOrchestrator orchestrator,
            @Value("${agent.jobs.dir:agent-jobs}") String jobsDir,
            @Value("${agent.worker.script:agentworker/run-job.js}") String workerScript,
            @Value("${agent.engineering.script:agentworker/run-engineering-job.js}") String engineeringScript,
            @Value("${agent.engineering.dsh-bin:agentworker/runtime/dsh/lib/node_modules/@deepseek-ai/dsh/lib/bin.js}") String engineeringDshBin,
            @Value("${agent.engineering.dsh-home:agentworker/runtime/dsh-home}") String engineeringDshHome,
            @Value("${agent.engineering.profile-patch:}") String engineeringProfilePatch,
            @Value("${agent.engineering.venv-bin:agentworker/runtime/venv/bin}") String engineeringVenvBin,
            @Value("${agent.engineering.sandbox:false}") boolean engineeringSandbox,
            @Value("${agent.engineering.sandbox-script:agentworker/sandbox-run.sh}") String engineeringSandboxScript,
            @Value("${agent.engineering.model:deepseek-flash}") String engineeringModel,
            @Value("${agent.engineering.base-url:}") String engineeringBaseUrl,
            @Value("${agent.worker.frontend-root:../frontendciphertool}") String frontendRoot,
            @Value("${agent.worker.node:}") String nodePath,
            @Value("${agent.worker.model:}") String workerModel,
            @Value("${server.port:8080}") int serverPort,
            @Value("${agent.worker.timeout-ms:1800000}") long workerTimeoutMs,
            @Value("${agent.jobs.retention-days:7}") int retentionDays,
            @Value("${agent.jobs.max:300}") int maxJobs,
            @Value("${agent.jobs.stale-seconds:900}") long staleSeconds) {
        this.objectMapper = objectMapper;
        this.generatedImageStore = generatedImageStore;
        this.imageGenerationService = imageGenerationService;
        this.videoGenerationService = videoGenerationService;
        this.orchestrator = orchestrator;
        this.rootDir = Path.of(jobsDir).toAbsolutePath().normalize();
        this.ticketsDir = rootDir.resolve("tickets");
        this.workerScript = Path.of(workerScript).toAbsolutePath().normalize();
        this.engineeringScript = Path.of(engineeringScript).toAbsolutePath().normalize();
        this.engineeringDshBin = engineeringDshBin == null ? "" : engineeringDshBin.trim();
        this.engineeringDshHome = engineeringDshHome == null ? "" : engineeringDshHome.trim();
        this.engineeringProfilePatch = Path.of(engineeringProfilePatch).toAbsolutePath().normalize();
        this.engineeringVenvBin = engineeringVenvBin == null ? "" : engineeringVenvBin.trim();
        this.engineeringSandbox = engineeringSandbox;
        this.engineeringSandboxScript = engineeringSandboxScript == null ? Path.of("agentworker/sandbox-run.sh").toAbsolutePath().normalize() : Path.of(engineeringSandboxScript.trim()).toAbsolutePath().normalize();
        this.engineeringModel = engineeringModel == null ? "" : engineeringModel.trim();
        this.engineeringBaseUrl = engineeringBaseUrl == null ? "" : engineeringBaseUrl.trim();
        this.frontendRoot = Path.of(frontendRoot).toAbsolutePath().normalize();
        this.configuredNodePath = nodePath == null ? "" : nodePath.trim();
        this.workerModel = workerModel == null ? "" : workerModel.trim();
        this.apiBase = "http://127.0.0.1:" + Math.max(1, serverPort);
        this.workerTimeoutMs = Math.max(60_000L, workerTimeoutMs);
        this.retentionDays = Math.max(1, retentionDays);
        this.maxJobs = Math.max(20, maxJobs);
        this.staleMillis = Math.max(120_000L, staleSeconds * 1000L);
    }

    @PostConstruct
    public void init() {
        try {
            Files.createDirectories(rootDir);
            Files.createDirectories(ticketsDir);
        } catch (IOException e) {
            log.error("Failed to create agent job directory {}", rootDir, e);
        }
        loadExistingJobs();
        loadExistingTickets();
        migrateLegacyEngineeringTickets();
        resumeEngineeringJobsAfterStartup();
        scheduler.scheduleWithFixedDelay(this::refreshVideoJobs, 3, 4, TimeUnit.SECONDS);
        scheduler.scheduleWithFixedDelay(this::reapAndCleanup, 60, 60, TimeUnit.SECONDS);
        scheduler.schedule(this::migrateLegacyImageResults, 3, TimeUnit.SECONDS);
        log.info("Agent job store ready: dir={}, workerScript={}, frontendRoot={}, apiBase={}, tickets={}",
                rootDir, workerScript, frontendRoot, apiBase, tickets.size());
    }

    @PreDestroy
    public void shutdown() {
        scheduler.shutdownNow();
        imageExecutor.shutdownNow();
        videoExecutor.shutdownNow();
        engineeringIntakeExecutor.shutdownNow();
        jobs.values().forEach(job -> {
            Process process = job.process;
            if (process != null && process.isAlive()) {
                process.destroy();
            }
        });
    }

    /* ------------------------------------------------------------------ */
    /* 提交                                                                */
    /* ------------------------------------------------------------------ */

    @Override
    public Map<String, Object> submit(String account, String authorization, AgentJobRequest request) {
        String kind = normalizeKind(request.getKind());
        String chatId = trimTo(request.getChatId(), 160);
        String messageId = trimTo(request.getMessageId(), 160);
        if (chatId.isBlank() || messageId.isBlank()) {
            throw new IllegalArgumentException("会话或消息 ID 不能为空");
        }
        JsonNode payload = request.getPayload() == null ? objectMapper.createObjectNode() : request.getPayload();
        ensurePayload(kind, payload);

        String jobId = "job_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20);
        Job job = new Job(jobId, kind, account, chatId, messageId, promptPreview(kind, payload), rootDir.resolve(jobId));
        try {
            Files.createDirectories(job.dir);
        } catch (IOException e) {
            throw new IllegalStateException("创建后台任务目录失败", e);
        }
        synchronized (job.lock) {
            writeJobJson(job);
            writeFreshState(job, kind);
            jobs.put(jobId, job);
        }

        try {
            switch (kind) {
                case "agent" -> startAgentJob(job, authorization, payload);
                case "engineering" -> submitEngineeringTrigger(job, payload);
                case "image" -> scheduleImageJob(job, payload);
                case "video" -> scheduleVideoJob(job, payload);
                default -> throw new IllegalArgumentException("不支持的任务类型: " + kind);
            }
        } catch (RuntimeException e) {
            log.error("Failed to start agent job {}", jobId, e);
            failJob(job, "任务启动失败: " + rootMessage(e));
            if ("engineering".equals(kind)) pumpEngineeringQueue(job.account);
        }
        return view(job, false, 0, -1, false);
    }

    private void ensurePayload(String kind, JsonNode payload) {
        switch (kind) {
            case "agent" -> {
                String userMessage = text(payload, "userMessage");
                if (userMessage.isBlank()) {
                    throw new IllegalArgumentException("Agent 任务缺少 userMessage");
                }
                if (!payload.path("messages").isArray() || payload.path("messages").isEmpty()) {
                    throw new IllegalArgumentException("Agent 任务缺少 messages");
                }
            }
            case "engineering" -> {
                String userMessage = text(payload, "userMessage");
                if (userMessage.isBlank()) {
                    throw new IllegalArgumentException("工程任务缺少 userMessage");
                }
                if (userMessage.length() > 12000) {
                    throw new IllegalArgumentException("工程任务描述过长");
                }
            }
            case "image" -> {
                if (text(payload, "prompt").isBlank()) {
                    throw new IllegalArgumentException("图片生成提示不能为空");
                }
            }
            case "video" -> {
                if (text(payload, "prompt").isBlank()) {
                    throw new IllegalArgumentException("视频创作提示不能为空");
                }
            }
            default -> throw new IllegalArgumentException("不支持的任务类型: " + kind);
        }
    }

    /* ------------------------------------------------------------------ */
    /* Agent：独立 Node 进程复用前端 AgentRuntime                           */
    /* ------------------------------------------------------------------ */

    private void startAgentJob(Job job, String authorization, JsonNode payload) {
        Path payloadFile = job.dir.resolve("payload.json");
        Path authFile = job.dir.resolve("auth.txt");
        try {
            Files.writeString(payloadFile, objectMapper.writeValueAsString(payload), StandardCharsets.UTF_8,
                    StandardOpenOption.CREATE, StandardOpenOption.TRUNCATE_EXISTING, StandardOpenOption.WRITE);
            try {
                restrictPermissions(payloadFile);
            } catch (Exception ignored) {
            }
            String auth = authorization == null ? "" : authorization.trim();
            Files.writeString(authFile, auth, StandardCharsets.UTF_8,
                    StandardOpenOption.CREATE, StandardOpenOption.TRUNCATE_EXISTING, StandardOpenOption.WRITE);
            try {
                restrictPermissions(authFile);
            } catch (Exception ignored) {
            }

            updateState(job, state -> {
                state.put("status", "running");
                state.put("phase", "plan");
                state.put("startedAt", nowIso());
                state.put("error", "");
            });

            List<String> command = new ArrayList<>();
            command.add(resolveNodeBinary());
            command.add(workerScript.toString());
            command.add(job.dir.toString());

            ProcessBuilder builder = new ProcessBuilder(command);
            builder.directory(rootDir.toFile());
            builder.redirectErrorStream(true);
            builder.redirectOutput(ProcessBuilder.Redirect.appendTo(job.dir.resolve("worker.log").toFile()));
            Map<String, String> env = builder.environment();
            env.put("AGENT_WORKER_FRONTEND_ROOT", frontendRoot.toString());
            env.put("CIPHERTOOL_API_BASE", apiBase);
            env.put("AGENT_WORKER_TIMEOUT_MS", String.valueOf(workerTimeoutMs));
            if (!workerModel.isBlank()) {
                env.put("AGENT_WORKER_MODEL", workerModel);
            }
            env.putIfAbsent("PATH", "/usr/local/bin:/usr/bin:/bin");
            Process process = builder.start();
            job.process = process;

            Thread waiter = new Thread(() -> {
                int exit = -1;
                try {
                    exit = process.waitFor();
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                } finally {
                    onAgentProcessExit(job, exit);
                }
            }, "agent-job-" + job.id);
            waiter.setDaemon(true);
            waiter.start();
            log.info("Agent job {} started (pid={})", job.id, process.pid());
        } catch (Exception e) {
            cleanupSensitiveFiles(job);
            throw new IllegalStateException("启动后台 Agent 进程失败: " + rootMessage(e), e);
        }
    }

    private void onAgentProcessExit(Job job, int exitCode) {
        cleanupSensitiveFiles(job);
        ObjectNode state = readState(job, true);
        String status = state == null ? "" : state.path("status").asText("");
        if (!TERMINAL.contains(status)) {
            failJob(job, exitCode == 0
                    ? "后台 Agent 进程结束但没有写入结果"
                    : "后台 Agent 进程异常退出（exit=" + exitCode + "）");
        }
        log.info("Agent job {} finished, exit={}, status={}", job.id, exitCode, status);
    }

    /* ------------------------------------------------------------------ */
    /* 工程任务：super-agent 控制面（工单 / 主控评估 / 延续）与执行 Worker    */
    /* ------------------------------------------------------------------ */

    private String chatWorkspaceKey(String account, String chatId) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest((String.valueOf(account) + "\u0000" + String.valueOf(chatId)).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash).substring(0, 32);
        } catch (Exception e) {
            throw new IllegalStateException("计算工程对话工作区失败: " + rootMessage(e), e);
        }
    }

    private void submitEngineeringTrigger(Job job, JsonNode payload) {
        writeEngineeringPayload(job, payload);
        updateState(job, state -> {
            state.put("status", "queued");
            state.put("phase", "assessing");
            state.put("progress", 1);
            state.put("startedAt", "");
            state.put("error", "");
        });
        try {
            engineeringIntakeExecutor.submit(() -> assessEngineeringTrigger(job));
        } catch (RejectedExecutionException e) {
            log.error("Engineering intake executor rejected job {}", job.id);
            failJob(job, "工程任务评估队列不可用");
        }
    }

    private List<EngineeringOrchestrator.HistoryMessage> extractHistoryMessages(JsonNode payload) {
        List<EngineeringOrchestrator.HistoryMessage> result = new ArrayList<>();
        JsonNode messages = payload == null ? null : payload.get("messages");
        if (messages == null || !messages.isArray()) return result;
        int start = Math.max(0, messages.size() - 12);
        for (int i = start; i < messages.size(); i++) {
            JsonNode item = messages.get(i);
            if (item == null || !item.isObject()) continue;
            String content = item.path("content").asText("");
            if (content.isBlank()) continue;
            EngineeringOrchestrator.HistoryMessage message = new EngineeringOrchestrator.HistoryMessage();
            message.role = "assistant".equalsIgnoreCase(item.path("role").asText("")) ? "assistant" : "user";
            message.content = trimTo(content, 2000);
            result.add(message);
        }
        return result;
    }

    private void assessEngineeringTrigger(Job job) {
        String lockKey = String.valueOf(job.account) + "\u0000" + String.valueOf(job.chatId);
        Object lock = engineeringIntakeLocks.computeIfAbsent(lockKey, key -> new Object());
        synchronized (lock) {
            JsonNode payload = null;
            try {
                ObjectNode currentState = readState(job, true);
                if (currentState == null || TERMINAL.contains(currentState.path("status").asText(""))) return;
                try {
                    payload = objectMapper.readTree(job.dir.resolve("payload.json").toFile());
                } catch (Exception e) {
                    failJob(job, "读取工程任务参数失败: " + rootMessage(e));
                    return;
                }
                ensureLegacyTicketForChat(job.account, job.chatId);
                String userMessage = text(payload, "userMessage");
                List<EngineeringOrchestrator.TicketOption> options = ticketOptions(job.account, job.chatId);
                EngineeringOrchestrator.Assessment assessment;
                try {
                    assessment = orchestrator.assess(
                            userMessage,
                            text(payload, "attachmentContext"),
                            text(payload, "taskType"),
                            job.chatId,
                            extractHistoryMessages(payload),
                            options);
                } catch (Exception e) {
                    log.warn("Engineering orchestrator failed for job {}: {}", job.id, rootMessage(e));
                    assessment = orchestrator.fallback(userMessage, job.chatId, options, "评估模型调用失败: " + rootMessage(e));
                }
                if (assessment == null) {
                    assessment = orchestrator.fallback(userMessage, job.chatId, options, "评估结果为空");
                }
                currentState = readState(job, true);
                if (currentState == null || TERMINAL.contains(currentState.path("status").asText(""))) return;
                if (EngineeringOrchestrator.ACTION_IGNORE.equals(assessment.action)) {
                    handleIgnoredEngineeringTrigger(job, assessment);
                    return;
                }
                Ticket ticket = null;
                if (EngineeringOrchestrator.ACTION_CONTINUE.equals(assessment.action)) {
                    ticket = tickets.get(assessment.ticketId);
                    if (ticket != null && !Objects.equals(ticket.account, job.account)) ticket = null;
                }
                String decision = EngineeringOrchestrator.ACTION_CONTINUE;
                if (ticket == null) {
                    decision = EngineeringOrchestrator.ACTION_NEW;
                    ticket = createTicket(job.account, job.chatId, assessment, userMessage);
                }
                attachJobToTicket(job, ticket, payload, decision, assessment);
                pumpEngineeringQueue(job.account);
            } catch (Exception e) {
                log.error("Engineering assessment failed for job {}, falling back to new ticket: {}", job.id, rootMessage(e));
                try {
                    if (payload == null) payload = objectMapper.readTree(job.dir.resolve("payload.json").toFile());
                    String userMessage = text(payload, "userMessage");
                    EngineeringOrchestrator.Assessment fallback = orchestrator.fallback(
                            userMessage, job.chatId, ticketOptions(job.account, job.chatId), "评估流程异常: " + rootMessage(e));
                    Ticket ticket = createTicket(job.account, job.chatId, fallback, userMessage);
                    attachJobToTicket(job, ticket, payload, EngineeringOrchestrator.ACTION_NEW, fallback);
                    pumpEngineeringQueue(job.account);
                } catch (Exception inner) {
                    failJob(job, "工程任务评估失败: " + rootMessage(inner));
                }
            }
        }
    }

    private void handleIgnoredEngineeringTrigger(Job job, EngineeringOrchestrator.Assessment assessment) {
        job.decision = EngineeringOrchestrator.ACTION_IGNORE;
        job.decisionReason = trimTo(assessment.reason, 500);
        writeJobJson(job);
        updateState(job, state -> {
            state.put("decision", EngineeringOrchestrator.ACTION_IGNORE);
            state.put("decisionReason", trimTo(assessment.reason, 500));
        });
        ObjectNode result = objectMapper.createObjectNode();
        String reply = assessment.reply == null || assessment.reply.isBlank()
                ? "收到，有需要继续处理的工程任务随时告诉我。"
                : trimTo(assessment.reply.trim(), 1000);
        result.put("content", reply);
        result.putArray("files");
        completeJob(job, result);
        log.info("Engineering trigger ignored for job {}: {}", job.id, trimTo(assessment.reason, 200));
    }

    private void writeEngineeringPayload(Job job, JsonNode payload) {
        Path payloadFile = job.dir.resolve("payload.json");
        try {
            Files.writeString(payloadFile, objectMapper.writeValueAsString(payload), StandardCharsets.UTF_8,
                    StandardOpenOption.CREATE, StandardOpenOption.TRUNCATE_EXISTING, StandardOpenOption.WRITE);
            try {
                restrictPermissions(payloadFile);
            } catch (Exception ignored) {
            }
        } catch (IOException e) {
            throw new IllegalStateException("写入工程任务参数失败: " + rootMessage(e), e);
        }
    }

    private Ticket createTicket(String account, String chatId, EngineeringOrchestrator.Assessment assessment, String userMessage) {
        String id = "tkt_" + UUID.randomUUID().toString().replace("-", "").substring(0, 16);
        String title = sanitizeTicketTitle(assessment.title, userMessage);
        String objective = assessment.objective == null || assessment.objective.isBlank()
                ? trimTo(userMessage == null ? "" : userMessage.replaceAll("\\s+", " ").trim(), 600)
                : trimTo(assessment.objective.replaceAll("\\s+", " ").trim(), 600);
        long now = System.currentTimeMillis();
        Ticket ticket = new Ticket(id, account, title, objective, "tickets/" + id + "/chat", chatId, now);
        ticket.chatIds.add(chatId);
        tickets.put(id, ticket);
        saveTicket(ticket);
        log.info("Created engineering ticket {} for account {} chat {}: {}", id, account, chatId, title);
        return ticket;
    }

    private String sanitizeTicketTitle(String title, String userMessage) {
        String value = title == null ? "" : title.replaceAll("[\\r\\n]+", " ")
                .replaceAll("^[\"'“”「」]+|[\"'“”「」]+$", "").trim();
        if (value.isEmpty()) {
            String text = userMessage == null ? "" : userMessage.replaceAll("\\s+", " ").trim();
            value = text.isEmpty() ? "工程任务" : (text.length() > 18 ? text.substring(0, 18) : text);
        }
        return value.length() > 28 ? value.substring(0, 28) : value;
    }

    private void attachJobToTicket(Job job, Ticket ticket, JsonNode rawPayload, String decision, EngineeringOrchestrator.Assessment assessment) {
        job.ticketId = ticket.id;
        job.decision = decision;
        job.decisionReason = trimTo(assessment.reason, 500);
        String userMessage = text(rawPayload, "userMessage");
        int assignmentIndex;
        synchronized (ticket.lock) {
            ticket.chatIds.add(job.chatId);
            if (!ticket.assignmentIds.contains(job.id)) ticket.assignmentIds.add(job.id);
            ObjectNode event = objectMapper.createObjectNode();
            event.put("at", nowIso());
            event.put("chatId", job.chatId);
            event.put("messageId", job.messageId);
            event.put("jobId", job.id);
            event.put("action", decision);
            event.put("reason", trimTo(assessment.reason, 500));
            event.put("preview", trimTo(userMessage.replaceAll("\\s+", " "), 300));
            event.put("model", assessment.model == null ? "" : assessment.model);
            event.put("fallback", assessment.fallback);
            ticket.assessments.add(event);
            if (ticket.assessments.size() > 60) {
                ticket.assessments.subList(0, ticket.assessments.size() - 60).clear();
            }
            ticket.updatedAt = System.currentTimeMillis();
            assignmentIndex = ticket.assignmentIds.size();
            saveTicket(ticket);
        }
        ObjectNode enriched = rawPayload != null && rawPayload.isObject()
                ? ((ObjectNode) rawPayload).deepCopy()
                : objectMapper.createObjectNode();
        enriched.put("ticketId", ticket.id);
        enriched.put("ticketTitle", ticket.title);
        enriched.put("ticketObjective", ticket.objective);
        enriched.put("ticketAssignmentIndex", assignmentIndex);
        enriched.put("ticketContinued", assignmentIndex > 1);
        writeEngineeringPayload(job, enriched);
        writeJobJson(job);
        updateState(job, state -> {
            state.put("ticketId", ticket.id);
            state.put("ticketTitle", ticket.title);
            state.put("decision", decision);
            state.put("decisionReason", trimTo(assessment.reason, 500));
            state.put("status", "queued");
            state.put("phase", "queued");
            state.put("progress", 1);
        });
        log.info("Engineering job {} attached to ticket {} ({}), assignment #{}", job.id, ticket.id, decision, assignmentIndex);
    }

    private Ticket legacyTicketForJobs(String account, String chatId, List<Job> related) {
        String key = chatWorkspaceKey(account, chatId);
        String id = "tkt_" + key.substring(0, 16);
        Ticket existing = tickets.get(id);
        if (existing != null) return existing;
        List<Job> ordered = new ArrayList<>(related);
        ordered.sort(Comparator.comparingLong(job -> job.createdAt == 0 ? job.order : job.createdAt));
        Job latest = null;
        for (Job job : ordered) {
            if (latest == null || job.createdAt > latest.createdAt || (job.createdAt == latest.createdAt && job.order > latest.order)) {
                latest = job;
            }
        }
        long now = System.currentTimeMillis();
        long createdAt = ordered.isEmpty() ? now : ordered.get(0).createdAt;
        long updatedAt = ordered.isEmpty() ? now : ordered.get(ordered.size() - 1).updatedAt;
        String preview = latest == null || latest.promptPreview == null ? "" : latest.promptPreview.replaceAll("\\s+", " ").trim();
        String title = preview.isEmpty() ? "历史工程对话" : (preview.length() > 28 ? preview.substring(0, 28) : preview);
        Ticket ticket = new Ticket(id, account, title, preview, "chat-workspaces/" + key, chatId, createdAt);
        ticket.updatedAt = updatedAt;
        ticket.legacy = true;
        ticket.chatIds.add(chatId);
        for (Job job : ordered) {
            if (!ticket.assignmentIds.contains(job.id)) ticket.assignmentIds.add(job.id);
            if (job.ticketId == null || job.ticketId.isBlank()) job.ticketId = id;
        }
        if (latest != null) {
            ObjectNode state = readState(latest, false);
            if (state != null && TERMINAL.contains(state.path("status").asText(""))) {
                ticket.lastOutcome = state.path("status").asText("");
                ticket.summary = ticketSummary(latest, state);
            }
        }
        tickets.put(id, ticket);
        saveTicket(ticket);
        for (Job job : ordered) writeJobJson(job);
        return ticket;
    }

    private String ticketSummary(Job job, ObjectNode state) {
        if (state == null) return "";
        String status = state.path("status").asText("");
        if ("completed".equals(status)) {
            JsonNode result = state.get("result");
            String content = result != null && result.isObject() ? result.path("content").asText("") : state.path("content").asText("");
            return trimTo(content.replaceAll("\\s+", " ").trim(), 500);
        }
        if ("failed".equals(status) || "cancelled".equals(status)) {
            return trimTo(state.path("error").asText("").replaceAll("\\s+", " ").trim(), 500);
        }
        return "";
    }

    private void migrateLegacyEngineeringTickets() {
        Map<String, List<Job>> groups = new LinkedHashMap<>();
        Map<String, String[]> keys = new LinkedHashMap<>();
        for (Job job : jobs.values()) {
            if (!"engineering".equals(job.kind)) continue;
            if (EngineeringOrchestrator.ACTION_IGNORE.equals(job.decision)) continue;
            if (job.ticketId != null && !job.ticketId.isBlank()) continue;
            String key = String.valueOf(job.account) + "\u0000" + String.valueOf(job.chatId);
            groups.computeIfAbsent(key, k -> new ArrayList<>()).add(job);
            keys.putIfAbsent(key, new String[]{job.account, job.chatId});
        }
        for (Map.Entry<String, List<Job>> entry : groups.entrySet()) {
            String[] pair = keys.get(entry.getKey());
            legacyTicketForJobs(pair[0], pair[1], entry.getValue());
        }
        if (!groups.isEmpty()) log.info("Migrated {} legacy engineering chat(s) into tickets", groups.size());
    }

    private void ensureLegacyTicketForChat(String account, String chatId) {
        String relative = "chat-workspaces/" + chatWorkspaceKey(account, chatId);
        for (Ticket ticket : tickets.values()) {
            if (Objects.equals(ticket.account, account) && relative.equals(ticket.chatDir)) return;
        }
        Path workspace = rootDir.resolve(relative).resolve("workspace");
        if (!Files.isDirectory(workspace)) return;
        List<Job> related = new ArrayList<>();
        for (Job job : jobs.values()) {
            if (!"engineering".equals(job.kind)) continue;
            if (EngineeringOrchestrator.ACTION_IGNORE.equals(job.decision)) continue;
            if (job.ticketId != null && !job.ticketId.isBlank()) continue;
            if (!Objects.equals(job.account, account) || !Objects.equals(job.chatId, chatId)) continue;
            related.add(job);
        }
        legacyTicketForJobs(account, chatId, related);
    }

    private void loadExistingTickets() {
        if (!Files.isDirectory(ticketsDir)) return;
        try (var stream = Files.list(ticketsDir)) {
            stream.filter(Files::isDirectory).forEach(dir -> {
                Path meta = dir.resolve("ticket.json");
                if (!Files.isRegularFile(meta)) return;
                try {
                    JsonNode node = objectMapper.readTree(meta.toFile());
                    String id = node.path("id").asText("");
                    String account = node.path("account").asText("");
                    if (id.isBlank() || account.isBlank()) return;
                    Ticket ticket = new Ticket(
                            id,
                            account,
                            node.path("title").asText("工程任务"),
                            node.path("objective").asText(""),
                            node.path("chatDir").asText("tickets/" + id + "/chat"),
                            node.path("originChatId").asText(""),
                            node.path("createdAt").asLong(System.currentTimeMillis()));
                    ticket.updatedAt = node.path("updatedAt").asLong(ticket.createdAt);
                    ticket.lastOutcome = node.path("lastOutcome").asText("");
                    ticket.summary = node.path("summary").asText("");
                    ticket.legacy = node.path("legacy").asBoolean(false);
                    JsonNode chats = node.get("chatIds");
                    if (chats != null && chats.isArray()) {
                        chats.forEach(item -> {
                            String value = item.asText("");
                            if (!value.isBlank()) ticket.chatIds.add(value);
                        });
                    }
                    JsonNode assignments = node.get("assignmentIds");
                    if (assignments != null && assignments.isArray()) {
                        assignments.forEach(item -> {
                            String value = item.asText("");
                            if (!value.isBlank()) ticket.assignmentIds.add(value);
                        });
                    }
                    JsonNode assessments = node.get("assessments");
                    if (assessments != null && assessments.isArray()) {
                        assessments.forEach(item -> {
                            if (item instanceof ObjectNode event) ticket.assessments.add(event);
                        });
                    }
                    tickets.put(id, ticket);
                } catch (Exception e) {
                    log.warn("Skip unreadable engineering ticket metadata {}: {}", meta, rootMessage(e));
                }
            });
        } catch (IOException e) {
            log.warn("Failed to scan engineering ticket directory: {}", rootMessage(e));
        }
        log.info("Loaded {} engineering tickets from {}", tickets.size(), ticketsDir);
    }

    private void saveTicket(Ticket ticket) {
        synchronized (ticket.lock) {
            Path ticketDir = ticketsDir.resolve(ticket.id);
            try {
                Files.createDirectories(ticketDir);
                ObjectNode node = objectMapper.createObjectNode();
                node.put("id", ticket.id);
                node.put("account", ticket.account);
                node.put("title", ticket.title);
                node.put("objective", ticket.objective);
                node.put("chatDir", ticket.chatDir);
                node.put("originChatId", ticket.originChatId);
                ArrayNode chats = node.putArray("chatIds");
                for (String value : ticket.chatIds) chats.add(value);
                ArrayNode assignments = node.putArray("assignmentIds");
                for (String value : ticket.assignmentIds) assignments.add(value);
                ArrayNode assessmentArray = node.putArray("assessments");
                for (ObjectNode event : ticket.assessments) assessmentArray.add(event.deepCopy());
                node.put("lastOutcome", ticket.lastOutcome == null ? "" : ticket.lastOutcome);
                node.put("summary", ticket.summary == null ? "" : ticket.summary);
                node.put("createdAt", ticket.createdAt);
                node.put("updatedAt", ticket.updatedAt);
                node.put("legacy", ticket.legacy);
                Path file = ticketDir.resolve("ticket.json");
                Path tmp = ticketDir.resolve("ticket.json.tmp");
                Files.writeString(tmp, objectMapper.writeValueAsString(node), StandardCharsets.UTF_8,
                        StandardOpenOption.CREATE, StandardOpenOption.TRUNCATE_EXISTING, StandardOpenOption.WRITE);
                try {
                    Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
                } catch (Exception moveError) {
                    Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING);
                }
            } catch (IOException e) {
                log.warn("Failed to save engineering ticket {}: {}", ticket.id, rootMessage(e));
            }
        }
    }

    private Path ticketChatDirectory(Ticket ticket) {
        Path dir = rootDir.resolve(ticket.chatDir).normalize();
        if (!dir.startsWith(rootDir)) throw new IllegalStateException("工单工作区路径非法");
        try {
            Files.createDirectories(dir.resolve("workspace").resolve("deliverables"));
            Files.createDirectories(dir.resolve("home"));
        } catch (IOException e) {
            throw new IllegalStateException("创建工单工作区失败: " + rootMessage(e), e);
        }
        return dir;
    }

    private List<EngineeringOrchestrator.TicketOption> ticketOptions(String account, String chatId) {
        List<Ticket> owned = new ArrayList<>();
        for (Ticket ticket : tickets.values()) {
            if (Objects.equals(ticket.account, account)) owned.add(ticket);
        }
        owned.sort((a, b) -> Long.compare(b.updatedAt, a.updatedAt));
        List<EngineeringOrchestrator.TicketOption> options = new ArrayList<>();
        for (Ticket ticket : owned) {
            if (options.size() >= 24) break;
            EngineeringOrchestrator.TicketOption option = new EngineeringOrchestrator.TicketOption();
            option.id = ticket.id;
            option.title = ticket.title == null ? "" : ticket.title;
            option.objective = ticket.objective == null ? "" : ticket.objective;
            option.status = ticketStatus(ticket);
            option.lastOutcome = ticket.lastOutcome == null ? "" : ticket.lastOutcome;
            option.originChatId = ticket.originChatId == null ? "" : ticket.originChatId;
            option.updatedAt = ticket.updatedAt;
            option.summary = ticket.summary == null ? "" : ticket.summary;
            option.currentChat = ticket.chatIds.contains(chatId) || Objects.equals(ticket.originChatId, chatId);
            String preview = "";
            synchronized (ticket.lock) {
                if (!ticket.assessments.isEmpty()) {
                    preview = ticket.assessments.get(ticket.assessments.size() - 1).path("preview").asText("");
                }
            }
            option.preview = preview.isBlank() ? option.objective : preview;
            options.add(option);
        }
        return options;
    }

    private String ticketStatus(Ticket ticket) {
        List<String> ids;
        synchronized (ticket.lock) {
            ids = new ArrayList<>(ticket.assignmentIds);
        }
        boolean running = false;
        boolean queued = false;
        for (String jobId : ids) {
            Job job = jobs.get(jobId);
            if (job == null) continue;
            ObjectNode state = readState(job, false);
            String status = state == null ? "queued" : state.path("status").asText("queued");
            if (TERMINAL.contains(status)) continue;
            if ("queued".equals(status)) queued = true;
            else running = true;
        }
        if (running) return "running";
        if (queued) return "queued";
        return "waiting";
    }

    private Map<String, Object> ticketView(Ticket ticket) {
        List<String> assignmentIds;
        List<String> chatIds;
        List<ObjectNode> assessments = new ArrayList<>();
        String title;
        String objective;
        String originChatId;
        String lastOutcome;
        String summary;
        long createdAt;
        long updatedAt;
        boolean legacy;
        synchronized (ticket.lock) {
            assignmentIds = new ArrayList<>(ticket.assignmentIds);
            chatIds = new ArrayList<>(ticket.chatIds);
            for (ObjectNode event : ticket.assessments) assessments.add(event.deepCopy());
            title = ticket.title;
            objective = ticket.objective;
            originChatId = ticket.originChatId;
            lastOutcome = ticket.lastOutcome;
            summary = ticket.summary;
            createdAt = ticket.createdAt;
            updatedAt = ticket.updatedAt;
            legacy = ticket.legacy;
        }
        boolean running = false;
        boolean queued = false;
        int progress = 0;
        int latestProgress = 0;
        String activeJobId = "";
        String activePhase = "";
        List<Map<String, Object>> assignments = new ArrayList<>();
        for (String jobId : assignmentIds) {
            Job job = jobs.get(jobId);
            if (job == null) continue;
            ObjectNode state = readState(job, false);
            String status = state == null ? "queued" : state.path("status").asText("queued");
            int jobProgress = state == null ? 0 : state.path("progress").asInt(0);
            latestProgress = jobProgress;
            if (!TERMINAL.contains(status)) {
                if ("queued".equals(status)) queued = true;
                else {
                    running = true;
                    if (activeJobId.isBlank()) {
                        activeJobId = job.id;
                        activePhase = state == null ? "" : state.path("phase").asText("");
                        progress = jobProgress;
                    }
                }
            }
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", job.id);
            item.put("status", status);
            item.put("progress", jobProgress);
            item.put("phase", state == null ? "" : state.path("phase").asText(""));
            item.put("error", state == null ? "" : trimTo(state.path("error").asText(""), 300));
            item.put("createdAt", job.createdAt);
            assignments.add(item);
        }
        String status = running ? "running" : (queued ? "queued" : "waiting");
        ObjectNode lastEvent = assessments.isEmpty() ? null : assessments.get(assessments.size() - 1);
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("id", ticket.id);
        view.put("kind", "engineering-ticket");
        view.put("title", title == null ? "" : title);
        view.put("objective", objective == null ? "" : objective);
        view.put("status", status);
        view.put("progress", progress > 0 ? progress : latestProgress);
        view.put("lastOutcome", lastOutcome == null ? "" : lastOutcome);
        view.put("chatId", originChatId == null ? "" : originChatId);
        view.put("chatIds", chatIds);
        view.put("createdAt", createdAt);
        view.put("updatedAt", updatedAt);
        view.put("assignmentCount", assignmentIds.size());
        view.put("assignments", assignments.size() > 20 ? new ArrayList<>(assignments.subList(assignments.size() - 20, assignments.size())) : assignments);
        view.put("lastDecision", lastEvent == null ? "" : lastEvent.path("action").asText(""));
        view.put("lastDecisionReason", lastEvent == null ? "" : lastEvent.path("reason").asText(""));
        view.put("lastPreview", lastEvent == null ? "" : lastEvent.path("preview").asText(""));
        view.put("summary", summary == null ? "" : summary);
        view.put("legacy", legacy);
        view.put("activeJobId", activeJobId);
        view.put("activePhase", activePhase);
        return view;
    }

    @Override
    public List<Map<String, Object>> engineeringTickets(String account) {
        List<Ticket> owned = new ArrayList<>();
        for (Ticket ticket : tickets.values()) {
            if (Objects.equals(ticket.account, account)) owned.add(ticket);
        }
        owned.sort((a, b) -> Long.compare(b.updatedAt, a.updatedAt));
        List<Map<String, Object>> result = new ArrayList<>();
        for (Ticket ticket : owned) {
            result.add(ticketView(ticket));
            if (result.size() >= 100) break;
        }
        return result;
    }

    private void pumpEngineeringQueue(String account) {
        if (account == null || account.isBlank()) return;
        synchronized (engineeringQueueLock) {
            List<Job> pending = new ArrayList<>();
            for (Job candidate : jobs.values()) {
                if (!"engineering".equals(candidate.kind)) continue;
                if (!Objects.equals(candidate.account, account)) continue;
                if (candidate.process != null) continue;
                if (candidate.ticketId == null || candidate.ticketId.isBlank()) continue;
                ObjectNode state = readState(candidate, false);
                if (state == null || !"queued".equals(state.path("status").asText(""))) continue;
                if ("assessing".equals(state.path("phase").asText(""))) continue;
                pending.add(candidate);
            }
            pending.sort(Comparator.comparingLong(job -> job.order));
            for (Job candidate : pending) {
                if (candidate.process != null) continue;
                if (hasActiveEngineeringJobForChat(candidate.account, candidate.chatId, candidate.id)) continue;
                if (hasActiveEngineeringJobForTicket(candidate.ticketId, candidate.id)) continue;
                Ticket ticket = tickets.get(candidate.ticketId);
                if (ticket == null) {
                    failJob(candidate, "所属工单不存在");
                    continue;
                }
                JsonNode payload;
                try {
                    payload = objectMapper.readTree(candidate.dir.resolve("payload.json").toFile());
                } catch (Exception e) {
                    failJob(candidate, "读取排队任务参数失败: " + rootMessage(e));
                    continue;
                }
                try {
                    startEngineeringJob(candidate, payload, ticket);
                } catch (RuntimeException e) {
                    failJob(candidate, "任务启动失败: " + rootMessage(e));
                }
            }
        }
    }

    private boolean hasActiveEngineeringJobForChat(String account, String chatId, String excludeId) {
        for (Job other : jobs.values()) {
            if (!"engineering".equals(other.kind)) continue;
            if (excludeId != null && excludeId.equals(other.id)) continue;
            if (!Objects.equals(other.account, account) || !Objects.equals(other.chatId, chatId)) continue;
            if (isEngineeringJobActive(other)) return true;
        }
        return false;
    }

    private boolean hasActiveEngineeringJobForTicket(String ticketId, String excludeId) {
        if (ticketId == null || ticketId.isBlank()) return false;
        for (Job other : jobs.values()) {
            if (!"engineering".equals(other.kind)) continue;
            if (excludeId != null && excludeId.equals(other.id)) continue;
            if (!Objects.equals(other.ticketId, ticketId)) continue;
            if (isEngineeringJobActive(other)) return true;
        }
        return false;
    }

    private boolean isEngineeringJobActive(Job job) {
        Process process = job.process;
        if (process != null && process.isAlive()) return true;
        ObjectNode state = readState(job, false);
        if (state == null) return false;
        String status = state.path("status").asText("queued");
        if (TERMINAL.contains(status)) return false;
        return !"queued".equals(status);
    }

    private void resumeEngineeringJobsAfterStartup() {
        Set<String> accounts = new HashSet<>();
        for (Job job : jobs.values()) {
            if (!"engineering".equals(job.kind)) continue;
            if (job.process != null) continue;
            ObjectNode state = readState(job, false);
            String status = state == null ? "queued" : state.path("status").asText("queued");
            if (!"queued".equals(status)) continue;
            if (job.ticketId == null || job.ticketId.isBlank()) {
                Path payload = job.dir.resolve("payload.json");
                if (Files.isRegularFile(payload)) {
                    try {
                        engineeringIntakeExecutor.submit(() -> assessEngineeringTrigger(job));
                    } catch (RejectedExecutionException e) {
                        failJob(job, "恢复工程任务评估失败");
                    }
                } else {
                    failJob(job, "工程任务缺少参数，无法恢复评估");
                }
            } else {
                accounts.add(job.account);
            }
        }
        for (String account : accounts) pumpEngineeringQueue(account);
    }

    private void startEngineeringJob(Job job, JsonNode payload, Ticket ticket) {
        try {
            writeEngineeringPayload(job, payload);
            Files.createDirectories(job.dir.resolve("workspace"));
            Files.createDirectories(job.dir.resolve("home"));
            Files.createDirectories(job.dir.resolve("tmp"));
            Path chatDir = ticketChatDirectory(ticket);

            updateState(job, state -> {
                state.put("status", "running");
                state.put("phase", "queued");
                state.put("progress", 2);
                state.put("startedAt", nowIso());
                state.put("error", "");
                state.put("ticketId", ticket.id);
                state.put("ticketTitle", ticket.title);
            });

            List<String> command = new ArrayList<>();
            if (engineeringSandbox) {
                command.add("/bin/bash");
                command.add(engineeringSandboxScript.toString());
                command.add(job.dir.toString());
            } else {
                command.add(resolveNodeBinary());
                command.add(engineeringScript.toString());
                command.add(job.dir.toString());
            }

            ProcessBuilder builder = new ProcessBuilder(command);
            builder.directory(rootDir.toFile());
            builder.redirectErrorStream(true);
            builder.redirectOutput(ProcessBuilder.Redirect.appendTo(job.dir.resolve("worker.log").toFile()));
            Map<String, String> env = builder.environment();
            // 工程任务只拿到运行所需的最小环境，站点数据库、短信、开发者登录等密钥不进入子进程。
            env.clear();
            String nodeDir = Path.of(resolveNodeBinary()).getParent().toString();
            StringBuilder path = new StringBuilder();
            if (!engineeringVenvBin.isBlank()) path.append(engineeringVenvBin).append(':');
            path.append(nodeDir).append(":/usr/local/bin:/usr/bin:/bin");
            env.put("PATH", path.toString());
            env.put("HOME", chatDir.resolve("home").toString());
            env.put("TMPDIR", job.dir.resolve("tmp").toString());
            env.put("LANG", "C.UTF-8");
            env.put("LC_ALL", "C.UTF-8");
            env.put("TZ", "Asia/Hong_Kong");
            env.put("NODE_ENV", "production");
            env.put("PYTHONUNBUFFERED", "1");
            env.put("PYTHONDONTWRITEBYTECODE", "1");
            env.put("ENGINEERING_DSH_BIN", engineeringDshBin);
            env.put("ENGINEERING_DSH_HOME", engineeringDshHome);
            env.put("ENGINEERING_PROFILE_PATCH", engineeringProfilePatch.toString());
            env.put("ENGINEERING_VENV_BIN", engineeringVenvBin);
            env.put("ENGINEERING_CHAT_DIR", chatDir.toString());
            if (!engineeringModel.isBlank()) env.put("ENGINEERING_MODEL", engineeringModel);
            if (!engineeringBaseUrl.isBlank()) env.put("DEEPSEEK_BASE_URL", engineeringBaseUrl);
            String apiKey = System.getenv("DEEPSEEK_API_KEY");
            if (apiKey == null || apiKey.isBlank()) apiKey = System.getenv("OPENAI_API_KEY");
            if (apiKey != null && !apiKey.isBlank()) env.put("DEEPSEEK_API_KEY", apiKey);
            Process process = builder.start();
            job.process = process;

            Thread waiter = new Thread(() -> {
                int exit = -1;
                try {
                    exit = process.waitFor();
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                } finally {
                    onEngineeringProcessExit(job, exit);
                }
            }, "engineering-job-" + job.id);
            waiter.setDaemon(true);
            waiter.start();
            log.info("Engineering job {} started (pid={}) for ticket {}", job.id, process.pid(), ticket.id);
        } catch (Exception e) {
            cleanupSensitiveFiles(job);
            throw new IllegalStateException("启动工程任务进程失败: " + rootMessage(e), e);
        }
    }

    private void onEngineeringProcessExit(Job job, int exitCode) {
        cleanupSensitiveFiles(job);
        ObjectNode state = readState(job, true);
        String status = state == null ? "" : state.path("status").asText("");
        if (!TERMINAL.contains(status)) {
            failJob(job, exitCode == 0
                    ? "工程任务进程结束但没有写入结果"
                    : "工程任务进程异常退出（exit=" + exitCode + "）");
            state = readState(job, true);
        }
        updateTicketOutcome(job, state);
        log.info("Engineering job {} finished, exit={}, status={}",
                job.id, exitCode, state == null ? "" : state.path("status").asText(""));
        pumpEngineeringQueue(job.account);
    }

    private void updateTicketOutcome(Job job, ObjectNode state) {
        if (job == null || job.ticketId == null || job.ticketId.isBlank() || state == null) return;
        String status = state.path("status").asText("");
        if (!TERMINAL.contains(status)) return;
        Ticket ticket = tickets.get(job.ticketId);
        if (ticket == null) return;
        String summary = ticketSummary(job, state);
        synchronized (ticket.lock) {
            List<String> ids = new ArrayList<>(ticket.assignmentIds);
            String latestId = ids.isEmpty() ? "" : ids.get(ids.size() - 1);
            if (!Objects.equals(latestId, job.id) && !ticket.lastOutcome.isBlank()) return;
            if (Objects.equals(ticket.lastOutcome, status) && Objects.equals(ticket.summary, summary)) return;
            ticket.lastOutcome = status;
            ticket.summary = summary;
            ticket.updatedAt = System.currentTimeMillis();
            saveTicket(ticket);
        }
    }

    @Override
    public Path deliverable(String account, String jobId, String name) {
        Job job = requireJob(account, jobId);
        if (name == null || name.isBlank() || name.contains("/") || name.contains("\\") || name.contains("..")) {
            return null;
        }
        Path dir = job.dir.resolve("deliverables").normalize();
        Path file = dir.resolve(name).normalize();
        if (!file.startsWith(dir) || !Files.isRegularFile(file)) return null;
        return file;
    }

    /* ------------------------------------------------------------------ */
    /* 图片：后台线程直接调用现有 ImageGenerationService                     */
    /* ------------------------------------------------------------------ */

    private void scheduleImageJob(Job job, JsonNode payload) {
        updateState(job, state -> {
            state.put("status", "running");
            state.put("phase", "connecting");
            state.put("startedAt", nowIso());
        });
        Future<?> future = imageExecutor.submit(() -> {
            try {
                ImageGenerationRequest request = buildImageRequest(payload);
                updateState(job, state -> state.put("phase", "generating"));
                ImageGenerationResponse response = imageGenerationService.generate(request);
                ObjectNode result = objectMapper.createObjectNode();
                result.put("content", response.getContent() == null ? "已生成图片。" : response.getContent());
                ArrayNode images = result.putArray("images");
                if (response.getImages() != null) {
                    for (ImageGenerationResponse.ImageItem item : response.getImages()) {
                        if (item == null || item.getUrl() == null || item.getUrl().isBlank()) continue;
                        ObjectNode image = images.addObject();
                        image.put("url", generatedImageStore.store(item.getUrl(), item.getMimeType()));
                        image.put("mimeType", item.getMimeType() == null ? "image/png" : item.getMimeType());
                        image.put("revisedPrompt", item.getRevisedPrompt() == null ? "" : item.getRevisedPrompt());
                    }
                }
                completeJob(job, result);
            } catch (Exception e) {
                failJob(job, "图片生成失败: " + rootMessage(e));
            }
        });
        job.future = future;
    }

    private ImageGenerationRequest buildImageRequest(JsonNode payload) {
        ImageGenerationRequest request = new ImageGenerationRequest();
        request.setPrompt(text(payload, "prompt"));
        request.setModel(blankToNull(text(payload, "model")));
        request.setSize(blankToNull(text(payload, "size")));
        request.setQuality(blankToNull(text(payload, "quality")));
        request.setResolution(blankToNull(text(payload, "resolution")));
        JsonNode n = payload.get("n");
        if (n != null && n.isNumber()) {
            request.setN(Math.max(1, Math.min(4, n.asInt())));
        }
        String reference = text(payload, "referenceImage");
        if (!reference.isBlank()) {
            request.setReferenceImage(reference);
        }
        return request;
    }

    /* ------------------------------------------------------------------ */
    /* 视频：提交上游后由调度线程持续轮询，页面关掉也会把成片落到任务里       */
    /* ------------------------------------------------------------------ */

    private void scheduleVideoJob(Job job, JsonNode payload) {
        updateState(job, state -> {
            state.put("status", "running");
            state.put("phase", "submitting");
            state.put("startedAt", nowIso());
        });
        Future<?> future = videoExecutor.submit(() -> {
            try {
                VideoGenerationRequest request = buildVideoRequest(payload);
                VideoGenerationResponse submitted = videoGenerationService.submit(request);
                if (submitted == null || submitted.getTaskId() == null || submitted.getTaskId().isBlank()) {
                    throw new IllegalStateException("视频任务创建接口没有返回 task_id");
                }
                updateState(job, state -> {
                    state.put("taskId", submitted.getTaskId());
                    state.put("phase", "queued");
                    state.put("status", "running");
                    if (submitted.getProgress() != null) state.put("progress", submitted.getProgress());
                });
                refreshVideoJob(job);
            } catch (Exception e) {
                failJob(job, "视频创作失败: " + rootMessage(e));
            }
        });
        job.future = future;
    }

    private VideoGenerationRequest buildVideoRequest(JsonNode payload) {
        VideoGenerationRequest request = new VideoGenerationRequest();
        request.setPrompt(text(payload, "prompt"));
        String aspect = text(payload, "aspectRatio");
        if (!aspect.isBlank()) request.setAspectRatio(aspect);
        return request;
    }

    private void refreshVideoJobs() {
        for (Job job : jobs.values()) {
            if (!"video".equals(job.kind)) continue;
            ObjectNode state = readState(job, false);
            if (state == null) continue;
            String status = state.path("status").asText("");
            if (TERMINAL.contains(status)) continue;
            String taskId = state.path("taskId").asText("");
            if (taskId.isBlank()) continue;
            if (!job.polling.compareAndSet(false, true)) continue;
            try {
                refreshVideoJob(job);
            } finally {
                job.polling.set(false);
            }
        }
    }

    private void refreshVideoJob(Job job) {
        ObjectNode state = readState(job, true);
        if (state == null) return;
        String taskId = state.path("taskId").asText("");
        if (taskId.isBlank()) return;
        try {
            VideoGenerationResponse response = videoGenerationService.status(taskId);
            if (response == null) return;
            String upstreamStatus = response.getStatus() == null ? "" : response.getStatus().toLowerCase(Locale.ROOT);
            int progress = response.getProgress() == null ? 0 : Math.max(0, Math.min(100, response.getProgress()));
            if ("completed".equals(upstreamStatus)) {
                ObjectNode result = objectMapper.createObjectNode();
                result.put("content", "已生成视频。");
                result.put("taskId", taskId);
                ArrayNode videos = result.putArray("videos");
                if (response.getVideos() != null) {
                    for (VideoGenerationResponse.VideoItem item : response.getVideos()) {
                        if (item == null || item.getUrl() == null || item.getUrl().isBlank()) continue;
                        ObjectNode video = videos.addObject();
                        video.put("url", item.getUrl());
                        video.put("mimeType", item.getMimeType() == null ? "video/mp4" : item.getMimeType());
                        if (item.getDurationSeconds() != null) video.put("durationSeconds", item.getDurationSeconds());
                        video.put("aspectRatio", item.getAspectRatio() == null ? "" : item.getAspectRatio());
                    }
                }
                completeJob(job, result);
                return;
            }
            if ("failed".equals(upstreamStatus) || "error".equals(upstreamStatus)) {
                failJob(job, response.getErrorMessage() == null || response.getErrorMessage().isBlank()
                        ? "视频生成失败" : response.getErrorMessage());
                return;
            }
            updateState(job, node -> {
                node.put("phase", normalizeVideoPhase(upstreamStatus));
                node.put("progress", progress);
                node.put("status", "running");
            });
        } catch (Exception e) {
            job.videoErrors.incrementAndGet();
            if (job.videoErrors.get() >= 6) {
                failJob(job, "视频状态查询连续失败: " + rootMessage(e));
            } else {
                log.warn("Video job {} status query failed ({}): {}", job.id, job.videoErrors.get(), rootMessage(e));
            }
        }
    }

    private String normalizeVideoPhase(String status) {
        if (status == null || status.isBlank()) return "processing";
        return switch (status) {
            case "queued", "pending", "submitted" -> "queued";
            case "running", "processing", "generating" -> "processing";
            default -> "processing";
        };
    }

    /* ------------------------------------------------------------------ */
    /* 查询 / 取消 / 认领                                                  */
    /* ------------------------------------------------------------------ */

    @Override
    public Map<String, Object> get(String account, String jobId, long after, long knownContentVersion, boolean includeResult) {
        Job job = requireJob(account, jobId);
        return view(job, true, Math.max(0, after), knownContentVersion, includeResult);
    }

    @Override
    public List<Map<String, Object>> active(String account) {
        long cutoff = System.currentTimeMillis() - MAX_JOB_AGE_MS;
        List<Map<String, Object>> result = new ArrayList<>();
        for (Job job : jobs.values()) {
            if (!Objects.equals(job.account, account)) continue;
            ObjectNode state = readState(job, false);
            String status = state == null ? "queued" : state.path("status").asText("queued");
            boolean terminal = TERMINAL.contains(status);
            if (terminal && job.acknowledged) continue;
            if (terminal && job.createdAt < cutoff) continue;
            result.add(view(job, false, 0, -1, false));
        }
        result.sort(Comparator.comparingLong(item -> -asLong(item.get("createdAt"))));
        if (result.size() > 50) {
            return new ArrayList<>(result.subList(0, 50));
        }
        return result;
    }

    @Override
    public List<Map<String, Object>> history(String account) {
        List<Map<String, Object>> result = new ArrayList<>();
        for (Job job : jobs.values()) {
            if (!Objects.equals(job.account, account)) continue;
            result.add(view(job, false, 0, -1, false));
        }
        result.sort(Comparator.comparingLong(item -> -asLong(item.get("createdAt"))));
        if (result.size() > 100) {
            return new ArrayList<>(result.subList(0, 100));
        }
        return result;
    }

    @Override
    public Map<String, Object> cancel(String account, String jobId) {
        Job job = requireJob(account, jobId);
        ObjectNode state = readState(job, false);
        String status = state == null ? "" : state.path("status").asText("");
        if (TERMINAL.contains(status)) {
            return view(job, true, 0, -1, true);
        }
        try {
            Files.writeString(job.dir.resolve("cancel"), "1", StandardCharsets.UTF_8,
                    StandardOpenOption.CREATE, StandardOpenOption.TRUNCATE_EXISTING, StandardOpenOption.WRITE);
        } catch (IOException ignored) {
        }
        if (job.process != null && job.process.isAlive()) {
            scheduler.schedule(() -> {
                if (job.process != null && job.process.isAlive()) {
                    job.process.destroy();
                }
            }, 2, TimeUnit.SECONDS);
        }
        if (job.future != null) {
            job.future.cancel(true);
        }
        updateState(job, node -> {
            node.put("status", "cancelled");
            node.put("error", "任务已取消");
        });
        cleanupSensitiveFiles(job);
        if ("engineering".equals(job.kind)) {
            updateTicketOutcome(job, readState(job, true));
            pumpEngineeringQueue(job.account);
        }
        return view(job, true, 0, -1, true);
    }

    @Override
    public void acknowledge(String account, String jobId) {
        Job job = requireJob(account, jobId);
        synchronized (job.lock) {
            job.acknowledged = true;
            writeJobJson(job);
        }
        cleanupSensitiveFiles(job);
    }

    private Job requireJob(String account, String jobId) {
        if (jobId == null || jobId.isBlank()) {
            throw new IllegalArgumentException("任务 ID 不能为空");
        }
        Job job = jobs.get(jobId.trim());
        if (job == null || !Objects.equals(job.account, account)) {
            throw new IllegalArgumentException("任务不存在或无权访问");
        }
        return job;
    }

    /* ------------------------------------------------------------------ */
    /* 状态与视图                                                          */
    /* ------------------------------------------------------------------ */

    private Map<String, Object> view(Job job, boolean includeContent, long after, long knownContentVersion, boolean includeResult) {
        ObjectNode state = readState(job, false);
        String status = state == null ? "queued" : state.path("status").asText("queued");
        long contentVersion = state == null ? 0 : state.path("contentVersion").asLong(0);
        long seq = state == null ? 0 : state.path("seq").asLong(0);
        Map<String, Object> view = new LinkedHashMap<>();
        view.put("id", job.id);
        view.put("kind", job.kind);
        view.put("status", status);
        view.put("phase", state == null ? "queued" : state.path("phase").asText(""));
        view.put("progress", state == null ? 0 : state.path("progress").asInt(0));
        view.put("chatId", job.chatId);
        view.put("messageId", job.messageId);
        view.put("promptPreview", job.promptPreview);
        view.put("createdAt", job.createdAt);
        view.put("updatedAt", state == null ? job.updatedAt : state.path("updatedAt").asLong(job.updatedAt));
        view.put("acknowledged", job.acknowledged);
        view.put("seq", seq);
        view.put("contentVersion", contentVersion);
        view.put("error", state == null ? "" : state.path("error").asText(""));
        if (state != null) {
            String taskId = state.path("taskId").asText("");
            if (!taskId.isBlank()) view.put("taskId", taskId);
        }
        String ticketId = job.ticketId != null && !job.ticketId.isBlank()
                ? job.ticketId
                : (state == null ? "" : state.path("ticketId").asText(""));
        if (!ticketId.isBlank()) {
            view.put("ticketId", ticketId);
            Ticket ticket = tickets.get(ticketId);
            String ticketTitle = ticket != null ? ticket.title : (state == null ? "" : state.path("ticketTitle").asText(""));
            if (ticketTitle != null && !ticketTitle.isBlank()) view.put("ticketTitle", ticketTitle);
        }
        String decision = state == null ? "" : state.path("decision").asText("");
        if (decision.isBlank() && job.decision != null) decision = job.decision;
        if (!decision.isBlank()) {
            view.put("decision", decision);
            String decisionReason = state == null ? "" : state.path("decisionReason").asText("");
            if (decisionReason.isBlank() && job.decisionReason != null) decisionReason = job.decisionReason;
            view.put("decisionReason", decisionReason);
        }
        if (includeContent && (knownContentVersion < 0 || contentVersion != knownContentVersion)) {
            view.put("content", state == null ? "" : state.path("content").asText(""));
        }
        if (includeContent) {
            view.put("events", eventsAfter(state, after));
        }
        boolean terminal = TERMINAL.contains(status);
        if (terminal && (includeResult || includeContent)) {
            JsonNode result = state == null ? null : state.get("result");
            view.put("result", result == null ? objectMapper.createObjectNode() : result);
        }
        return view;
    }

    private List<JsonNode> eventsAfter(ObjectNode state, long after) {
        List<JsonNode> events = new ArrayList<>();
        if (state == null) return events;
        JsonNode array = state.get("events");
        if (array == null || !array.isArray()) return events;
        for (JsonNode event : array) {
            if (event.path("seq").asLong(0) > after) {
                events.add(event);
            }
        }
        return events;
    }

    private ObjectNode readState(Job job, boolean force) {
        Path file = job.dir.resolve("state.json");
        try {
            if (!Files.isRegularFile(file)) {
                job.cachedState = null;
                return null;
            }
            long size = Files.size(file);
            long modified = Files.getLastModifiedTime(file).toMillis();
            if (!force && job.cachedState != null && size == job.cachedSize && modified == job.cachedMtime) {
                return job.cachedState;
            }
            ObjectNode parsed = (ObjectNode) objectMapper.readTree(file.toFile());
            job.cachedState = parsed;
            job.cachedSize = size;
            job.cachedMtime = modified;
            return parsed;
        } catch (Exception e) {
            if (job.cachedState != null) return job.cachedState;
            log.warn("Failed to read state for job {}: {}", job.id, rootMessage(e));
            return null;
        }
    }

    private void writeFreshState(Job job, String kind) {
        ObjectNode state = objectMapper.createObjectNode();
        state.put("version", STATE_VERSION);
        state.put("status", "queued");
        state.put("phase", "queued");
        state.put("seq", 0);
        state.put("contentVersion", 0);
        state.put("content", "");
        state.put("events", objectMapper.createArrayNode());
        state.put("error", "");
        state.put("progress", 0);
        state.put("startedAt", "");
        state.put("updatedAt", nowIso());
        if ("image".equals(kind)) state.put("progress", 0);
        writeStateFile(job, state);
    }

    private void updateState(Job job, Consumer<ObjectNode> mutator) {
        synchronized (job.lock) {
            ObjectNode state = readState(job, true);
            if (state == null) {
                state = objectMapper.createObjectNode();
                state.put("version", STATE_VERSION);
                state.put("events", objectMapper.createArrayNode());
            }
            mutator.accept(state);
            state.put("updatedAt", nowIso());
            writeStateFile(job, state);
        }
    }

    private void writeStateFile(Job job, ObjectNode state) {
        Path file = job.dir.resolve("state.json");
        Path tmp = job.dir.resolve("state.json.tmp");
        try {
            Files.writeString(tmp, objectMapper.writeValueAsString(state), StandardCharsets.UTF_8,
                    StandardOpenOption.CREATE, StandardOpenOption.TRUNCATE_EXISTING, StandardOpenOption.WRITE);
            try {
                Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } catch (Exception moveError) {
                Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING);
            }
            job.cachedState = state;
            job.cachedSize = Files.size(file);
            job.cachedMtime = Files.getLastModifiedTime(file).toMillis();
            job.updatedAt = System.currentTimeMillis();
        } catch (IOException e) {
            log.warn("Failed to write state for job {}: {}", job.id, rootMessage(e));
        }
    }

    private void completeJob(Job job, ObjectNode result) {
        updateState(job, state -> {
            state.put("status", "completed");
            state.put("phase", "completed");
            state.put("progress", 100);
            state.put("result", result);
            state.put("error", "");
            String content = result.path("content").asText("");
            if (!content.isBlank()) {
                state.put("content", content);
                state.put("contentVersion", state.path("contentVersion").asLong(0) + 1);
            }
        });
        cleanupSensitiveFiles(job);
        if ("engineering".equals(job.kind)) updateTicketOutcome(job, readState(job, true));
        log.info("Agent job {} completed ({})", job.id, job.kind);
    }

    private void failJob(Job job, String error) {
        updateState(job, state -> {
            state.put("status", "failed");
            state.put("phase", "failed");
            state.put("error", trimTo(error, 2000));
        });
        cleanupSensitiveFiles(job);
        if ("engineering".equals(job.kind)) updateTicketOutcome(job, readState(job, true));
        log.warn("Agent job {} failed: {}", job.id, error);
    }

    /* ------------------------------------------------------------------ */
    /* 持久化 / 恢复 / 清理                                                */
    /* ------------------------------------------------------------------ */

    /**
     * 旧版本把上游的 3–5MB data URL 直接写进任务结果，历史恢复后容易触发前端
     * localStorage 配额而被替换成“未保存”占位。启动后把这些结果转存成文件，
     * 旧任务也能按 URL 回放，用户不用重新出图。
     */
    private void migrateLegacyImageResults() {
        int migratedImages = 0;
        int migratedJobs = 0;
        for (Job job : jobs.values()) {
            if (!"image".equals(job.kind)) continue;
            synchronized (job.lock) {
                ObjectNode state = readState(job, true);
                if (state == null || !"completed".equals(state.path("status").asText(""))) continue;
                JsonNode result = state.get("result");
                if (result == null || !result.isObject()) continue;
                JsonNode images = result.get("images");
                if (images == null || !images.isArray()) continue;
                boolean changed = false;
                for (JsonNode node : images) {
                    if (!(node instanceof ObjectNode image)) continue;
                    String url = image.path("url").asText("");
                    if (!url.startsWith("data:")) continue;
                    String stored = generatedImageStore.store(url, image.path("mimeType").asText("image/png"));
                    if (stored != null && !stored.equals(url)) {
                        image.put("url", stored);
                        changed = true;
                        migratedImages += 1;
                    }
                }
                if (changed) {
                    state.put("updatedAt", nowIso());
                    writeStateFile(job, state);
                    migratedJobs += 1;
                }
            }
        }
        if (migratedImages > 0) {
            log.info("Migrated {} legacy image data URL(s) from {} job(s) to files", migratedImages, migratedJobs);
        }
    }

    private void loadExistingJobs() {
        if (!Files.isDirectory(rootDir)) return;
        try (var stream = Files.list(rootDir)) {
            stream.filter(Files::isDirectory).forEach(dir -> {
                Path meta = dir.resolve("job.json");
                if (!Files.isRegularFile(meta)) return;
                try {
                    JsonNode node = objectMapper.readTree(meta.toFile());
                    String id = node.path("id").asText("");
                    String kind = node.path("kind").asText("");
                    if (id.isBlank() || !KINDS.contains(kind)) return;
                    Job job = new Job(
                            id,
                            kind,
                            node.path("account").asText(""),
                            node.path("chatId").asText(""),
                            node.path("messageId").asText(""),
                            node.path("promptPreview").asText(""),
                            dir);
                    job.createdAt = node.path("createdAt").asLong(System.currentTimeMillis());
                    job.updatedAt = node.path("updatedAt").asLong(job.createdAt);
                    job.acknowledged = node.path("acknowledged").asBoolean(false);
                    job.ticketId = node.path("ticketId").asText("");
                    job.decision = node.path("decision").asText("");
                    job.decisionReason = node.path("decisionReason").asText("");
                    jobs.put(id, job);
                } catch (Exception e) {
                    log.warn("Skip unreadable agent job metadata {}: {}", meta, rootMessage(e));
                }
            });
        } catch (IOException e) {
            log.warn("Failed to scan agent job directory: {}", rootMessage(e));
        }
        log.info("Loaded {} agent jobs from {}", jobs.size(), rootDir);
    }

    private void writeJobJson(Job job) {
        ObjectNode node = objectMapper.createObjectNode();
        node.put("id", job.id);
        node.put("kind", job.kind);
        node.put("account", job.account);
        node.put("chatId", job.chatId);
        node.put("messageId", job.messageId);
        node.put("promptPreview", job.promptPreview);
        node.put("createdAt", job.createdAt);
        node.put("updatedAt", System.currentTimeMillis());
        node.put("acknowledged", job.acknowledged);
        if (job.ticketId != null && !job.ticketId.isBlank()) node.put("ticketId", job.ticketId);
        if (job.decision != null && !job.decision.isBlank()) node.put("decision", job.decision);
        if (job.decisionReason != null && !job.decisionReason.isBlank()) node.put("decisionReason", job.decisionReason);
        Path file = job.dir.resolve("job.json");
        Path tmp = job.dir.resolve("job.json.tmp");
        try {
            Files.writeString(tmp, objectMapper.writeValueAsString(node), StandardCharsets.UTF_8,
                    StandardOpenOption.CREATE, StandardOpenOption.TRUNCATE_EXISTING, StandardOpenOption.WRITE);
            try {
                Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
            } catch (Exception moveError) {
                Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING);
            }
        } catch (IOException e) {
            log.warn("Failed to write job metadata {}: {}", job.id, rootMessage(e));
        }
    }

    private void reapAndCleanup() {
        long now = System.currentTimeMillis();
        for (Job job : jobs.values()) {
            ObjectNode state = readState(job, false);
            String status = state == null ? "queued" : state.path("status").asText("queued");
            if (!TERMINAL.contains(status)) {
                if ("engineering".equals(job.kind) && "queued".equals(status) && job.process == null) {
                    continue;
                }
                long last = job.lastStateModified();
                if (last > 0 && now - last > staleMillis) {
                    if (job.process != null && job.process.isAlive()) {
                        job.process.destroy();
                    }
                    failJob(job, "后台任务长时间没有更新，已中断");
                    if ("engineering".equals(job.kind)) pumpEngineeringQueue(job.account);
                }
                continue;
            }
            if (job.acknowledged && now - job.updatedAt > Duration.ofDays(retentionDays).toMillis()) {
                deleteJob(job);
            }
        }
        if (jobs.size() > maxJobs) {
            jobs.values().stream()
                    .filter(job -> {
                        ObjectNode state = readState(job, false);
                        return state != null && TERMINAL.contains(state.path("status").asText(""));
                    })
                    .sorted(Comparator.comparingLong(job -> job.updatedAt))
                    .limit(Math.max(0, jobs.size() - maxJobs))
                    .toList()
                    .forEach(this::deleteJob);
        }
    }

    private void deleteJob(Job job) {
        synchronized (job.lock) {
            jobs.remove(job.id);
            try (var stream = Files.walk(job.dir)) {
                stream.sorted(Comparator.reverseOrder()).forEach(path -> {
                    try {
                        Files.deleteIfExists(path);
                    } catch (IOException ignored) {
                    }
                });
            } catch (IOException ignored) {
            }
        }
    }

    private void cleanupSensitiveFiles(Job job) {
        for (String name : List.of("auth.txt", "payload.json", "cancel")) {
            try {
                Files.deleteIfExists(job.dir.resolve(name));
            } catch (IOException ignored) {
            }
        }
    }

    private void restrictPermissions(Path file) throws IOException {
        try {
            Files.setPosixFilePermissions(file, java.nio.file.attribute.PosixFilePermissions.fromString("rw-------"));
        } catch (UnsupportedOperationException ignored) {
        }
    }

    /* ------------------------------------------------------------------ */
    /* 辅助                                                                */
    /* ------------------------------------------------------------------ */

    private String resolveNodeBinary() {
        if (!configuredNodePath.isBlank()) return configuredNodePath;
        for (String candidate : List.of(
                "/srv/wxbot/tools/node-v22.20.0-linux-x64/bin/node",
                "/usr/local/bin/node",
                "/usr/bin/node")) {
            Path path = Path.of(candidate);
            if (Files.isRegularFile(path) && Files.isExecutable(path)) return candidate;
        }
        return "node";
    }

    private String normalizeKind(String kind) {
        String value = kind == null ? "" : kind.trim().toLowerCase(Locale.ROOT);
        if (!KINDS.contains(value)) {
            throw new IllegalArgumentException("不支持的任务类型: " + kind);
        }
        return value;
    }

    private String promptPreview(String kind, JsonNode payload) {
        String text = "agent".equals(kind) || "engineering".equals(kind) ? text(payload, "userMessage") : text(payload, "prompt");
        return trimTo(text, 240);
    }

    private String text(JsonNode node, String field) {
        if (node == null) return "";
        JsonNode value = node.get(field);
        return value == null || value.isNull() ? "" : value.asText("").trim();
    }

    private String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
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

    private String nowIso() {
        return ISO.format(Instant.now());
    }

    private long asLong(Object value) {
        if (value instanceof Number number) return number.longValue();
        try {
            return Long.parseLong(String.valueOf(value));
        } catch (Exception e) {
            return 0L;
        }
    }

    private static final class Ticket {
        final String id;
        final String account;
        volatile String title;
        volatile String objective;
        final String chatDir;
        final String originChatId;
        final long createdAt;
        volatile long updatedAt;
        volatile String lastOutcome = "";
        volatile String summary = "";
        volatile boolean legacy;
        final Set<String> chatIds = ConcurrentHashMap.newKeySet();
        final List<String> assignmentIds = Collections.synchronizedList(new ArrayList<>());
        final List<ObjectNode> assessments = Collections.synchronizedList(new ArrayList<>());
        final Object lock = new Object();

        Ticket(String id, String account, String title, String objective, String chatDir, String originChatId, long createdAt) {
            this.id = id;
            this.account = account;
            this.title = title == null ? "" : title;
            this.objective = objective == null ? "" : objective;
            this.chatDir = chatDir == null ? "" : chatDir;
            this.originChatId = originChatId == null ? "" : originChatId;
            this.createdAt = createdAt;
            this.updatedAt = createdAt;
        }
    }

    private static final class Job {
        final String id;
        final String kind;
        final String account;
        final String chatId;
        final String messageId;
        final String promptPreview;
        final Path dir;
        final Object lock = new Object();
        final AtomicBoolean polling = new AtomicBoolean(false);
        final java.util.concurrent.atomic.AtomicInteger videoErrors = new java.util.concurrent.atomic.AtomicInteger();

        final long order = JOB_ORDER.incrementAndGet();
        volatile long createdAt = System.currentTimeMillis();
        volatile long updatedAt = System.currentTimeMillis();
        volatile boolean acknowledged;
        volatile String ticketId = "";
        volatile String decision = "";
        volatile String decisionReason = "";
        volatile Process process;
        volatile Future<?> future;
        volatile ObjectNode cachedState;
        volatile long cachedMtime = -1;
        volatile long cachedSize = -1;

        Job(String id, String kind, String account, String chatId, String messageId, String promptPreview, Path dir) {
            this.id = id;
            this.kind = kind;
            this.account = account;
            this.chatId = chatId;
            this.messageId = messageId;
            this.promptPreview = promptPreview;
            this.dir = dir;
        }

        long lastStateModified() {
            try {
                Path file = dir.resolve("state.json");
                if (!Files.isRegularFile(file)) return 0;
                FileTime time = Files.getLastModifiedTime(file);
                return time.toMillis();
            } catch (IOException e) {
                return 0;
            }
        }
    }
}
