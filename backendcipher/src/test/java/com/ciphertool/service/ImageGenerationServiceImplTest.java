package com.ciphertool.service;

import com.ciphertool.dto.ImageGenerationRequest;
import com.ciphertool.dto.ImageGenerationResponse;
import com.ciphertool.service.impl.ImageGenerationServiceImpl;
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
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Base64;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

import static org.assertj.core.api.Assertions.assertThat;

class ImageGenerationServiceImplTest {

    private static final String PNG_BASE64 =
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    private static final byte[] PNG_BYTES = Base64.getDecoder().decode(PNG_BASE64);

    @TempDir
    Path tempDir;

    private HttpServer upstream;
    private final List<String> requestBodies = new CopyOnWriteArrayList<>();
    private GeneratedImageStore store;

    @BeforeEach
    void setUp() throws IOException {
        upstream = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        upstream.createContext("/v1/images/generations", exchange -> respond(exchange));
        upstream.createContext("/v1/images/edits", exchange -> respond(exchange));
        upstream.start();
        store = new GeneratedImageStore(tempDir.toString(), 365, 100);
        store.init();
    }

    @AfterEach
    void tearDown() {
        upstream.stop(0);
        store.shutdown();
    }

    @Test
    void generationStoresUpstreamBase64AsReplayableFileUrl() throws Exception {
        ImageGenerationServiceImpl service = service();
        ImageGenerationRequest request = new ImageGenerationRequest();
        request.setPrompt("a red flag poster");

        ImageGenerationResponse response = service.generate(request);

        assertThat(response.getImages()).hasSize(1);
        String url = response.getImages().get(0).getUrl();
        assertThat(url).startsWith("/api/images/generated/img_").endsWith(".png");
        Path file = store.resolve(url.substring("/api/images/generated/".length()));
        assertThat(file).isNotNull();
        assertThat(Files.readAllBytes(file)).isEqualTo(PNG_BYTES);
    }

    @Test
    void previousGeneratedFileCanBeUsedAsReferenceWithoutExternalFetch() throws Exception {
        ImageGenerationServiceImpl service = service();
        String referenceUrl = store.store("data:image/png;base64," + PNG_BASE64, "image/png");
        ImageGenerationRequest request = new ImageGenerationRequest();
        request.setPrompt("make the flag brighter");
        request.setReferenceImage("https://www.paomian233.com" + referenceUrl);

        ImageGenerationResponse response = service.generate(request);

        assertThat(response.getImages()).hasSize(1);
        assertThat(requestBodies).hasSize(1);
        assertThat(requestBodies.get(0))
                .contains("\"image_url\":\"data:image/png;base64,")
                .doesNotContain("https://www.paomian233.com/api/images/generated/");
    }

    private ImageGenerationServiceImpl service() {
        return new ImageGenerationServiceImpl(
                "test-key",
                "http://127.0.0.1:" + upstream.getAddress().getPort() + "/v1",
                "gpt-image-test",
                "1024x1024",
                60,
                store);
    }

    private void respond(HttpExchange exchange) throws IOException {
        String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
        requestBodies.add(body);
        String response = "{\"created\":1,\"data\":[{\"b64_json\":\"" + PNG_BASE64 + "\"}]}";
        byte[] bytes = response.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json");
        exchange.sendResponseHeaders(200, bytes.length);
        try (OutputStream output = exchange.getResponseBody()) {
            output.write(bytes);
        }
    }
}
