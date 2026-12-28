package com.ciphertool.controller;

import com.ciphertool.service.GeneratedImageStore;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.nio.file.Files;
import java.nio.file.Path;

/**
 * 生成图片文件回放。文件名是随机不可猜测的，图片本身不带账号隐私内容，
 * 用公开 URL 是为了历史记录、Markdown 图片和 WebView 的 {@code <img>} 能直接加载。
 */
@RestController
@RequestMapping("/api/images/generated")
@CrossOrigin(origins = "*")
public class GeneratedImageController {

    private final GeneratedImageStore generatedImageStore;

    public GeneratedImageController(GeneratedImageStore generatedImageStore) {
        this.generatedImageStore = generatedImageStore;
    }

    @GetMapping("/{name}")
    public ResponseEntity<Resource> get(@PathVariable String name,
                                        @RequestParam(name = "preview", defaultValue = "false") boolean preview,
                                        @RequestParam(name = "full", defaultValue = "false") boolean full) {
        // ?preview=1 返回长边 1600 的压缩 JPEG（聊天区缩略）；
        // ?full=1 返回全分辨率高质量 JPEG（点「显示原图」用，避免直接下载数 MB 的 PNG）；
        // 不带参数仍回原始文件。
        Path file = full ? generatedImageStore.full(name)
                : preview ? generatedImageStore.preview(name)
                : generatedImageStore.resolve(name);
        if (file == null) {
            return ResponseEntity.notFound().build();
        }
        try {
            return ResponseEntity.ok()
                    .header(HttpHeaders.CACHE_CONTROL, "public, max-age=31536000, immutable")
                    .header("X-Content-Type-Options", "nosniff")
                    .contentType(MediaType.parseMediaType(
                            generatedImageStore.mimeType(file.getFileName().toString())))
                    .contentLength(Files.size(file))
                    .body(new FileSystemResource(file));
        } catch (Exception e) {
            return ResponseEntity.notFound().build();
        }
    }
}
