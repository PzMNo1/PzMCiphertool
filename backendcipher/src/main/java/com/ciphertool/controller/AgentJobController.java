package com.ciphertool.controller;

import com.ciphertool.dto.AgentJobRequest;
import com.ciphertool.dto.ApiResponse;
import com.ciphertool.service.AgentJobService;
import com.ciphertool.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;

/**
 * 后台任务入口。所有请求必须带登录态，并且只能访问自己账号的任务。
 */
@RestController
@RequestMapping("/api/agent-jobs")
@CrossOrigin(origins = "*")
public class AgentJobController {

    private final AgentJobService agentJobService;
    private final AuthService authService;

    public AgentJobController(AgentJobService agentJobService, AuthService authService) {
        this.agentJobService = agentJobService;
        this.authService = authService;
    }

    @PostMapping
    public ApiResponse<Map<String, Object>> submit(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @Valid @RequestBody AgentJobRequest request) {
        String account = authService.requireSessionAccount(authorization);
        return ApiResponse.success("任务已提交", agentJobService.submit(account, authorization, request));
    }

    @GetMapping("/active")
    public ApiResponse<List<Map<String, Object>>> active(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        String account = authService.requireSessionAccount(authorization);
        return ApiResponse.success("后台任务", agentJobService.active(account));
    }

    @GetMapping("/history")
    public ApiResponse<List<Map<String, Object>>> history(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        String account = authService.requireSessionAccount(authorization);
        return ApiResponse.success("工程任务", agentJobService.history(account));
    }

    @GetMapping("/tickets")
    public ApiResponse<List<Map<String, Object>>> tickets(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        String account = authService.requireSessionAccount(authorization);
        return ApiResponse.success("工程工单", agentJobService.engineeringTickets(account));
    }

    @GetMapping("/{jobId}")
    public ApiResponse<Map<String, Object>> get(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable String jobId,
            @RequestParam(value = "after", defaultValue = "0") long after,
            @RequestParam(value = "contentVersion", defaultValue = "-1") long contentVersion,
            @RequestParam(value = "includeResult", defaultValue = "false") boolean includeResult) {
        String account = authService.requireSessionAccount(authorization);
        return ApiResponse.success("任务状态", agentJobService.get(account, jobId, after, contentVersion, includeResult));
    }

    @PostMapping("/{jobId}/cancel")
    public ApiResponse<Map<String, Object>> cancel(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable String jobId) {
        String account = authService.requireSessionAccount(authorization);
        return ApiResponse.success("任务已取消", agentJobService.cancel(account, jobId));
    }

    @GetMapping("/{jobId}/files/{name}")
    public ResponseEntity<Resource> download(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable String jobId,
            @PathVariable String name) {
        String account = authService.requireSessionAccount(authorization);
        Path file = agentJobService.deliverable(account, jobId, name);
        if (file == null) {
            return ResponseEntity.notFound().build();
        }
        try {
            ContentDisposition disposition = ContentDisposition.attachment()
                    .filename(file.getFileName().toString(), StandardCharsets.UTF_8)
                    .build();
            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                    .contentType(mediaType(file))
                    .contentLength(Files.size(file))
                    .body(new FileSystemResource(file));
        } catch (Exception e) {
            return ResponseEntity.notFound().build();
        }
    }

    private MediaType mediaType(Path file) {
        String name = file.getFileName().toString().toLowerCase();
        if (name.endsWith(".pptx")) return MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.presentationml.presentation");
        if (name.endsWith(".docx")) return MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.wordprocessingml.document");
        if (name.endsWith(".xlsx")) return MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        if (name.endsWith(".pdf")) return MediaType.APPLICATION_PDF;
        if (name.endsWith(".zip")) return MediaType.parseMediaType("application/zip");
        if (name.endsWith(".png")) return MediaType.IMAGE_PNG;
        if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return MediaType.IMAGE_JPEG;
        if (name.endsWith(".md") || name.endsWith(".txt") || name.endsWith(".csv")) return MediaType.TEXT_PLAIN;
        return MediaType.APPLICATION_OCTET_STREAM;
    }

    @PostMapping("/{jobId}/ack")
    public ApiResponse<Void> acknowledge(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization,
            @PathVariable String jobId) {
        String account = authService.requireSessionAccount(authorization);
        agentJobService.acknowledge(account, jobId);
        return ApiResponse.success("任务已认领");
    }
}
