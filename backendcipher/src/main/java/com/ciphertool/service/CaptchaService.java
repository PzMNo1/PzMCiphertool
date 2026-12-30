package com.ciphertool.service;

import com.ciphertool.dto.CaptchaResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import javax.imageio.ImageIO;
import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Font;
import java.awt.GradientPaint;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.geom.AffineTransform;
import java.awt.geom.CubicCurve2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

/**
 * Self-hosted graphical captcha used before sending an SMS verification code.
 *
 * <p>Each challenge is stored in Redis with a short TTL and can be consumed only once.</p>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class CaptchaService {

    private static final String CAPTCHA_KEY_PREFIX = "auth:captcha:";
    private static final String GENERATE_LIMIT_KEY_PREFIX = "auth:captcha:gen:";
    private static final char[] ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ".toCharArray();
    private static final int IMAGE_WIDTH = 132;
    private static final int IMAGE_HEIGHT = 44;
    private static final int FONT_SIZE = 29;
    private static final int NOISE_LINES = 5;
    private static final int NOISE_DOTS = 55;

    private final StringRedisTemplate redisTemplate;
    private final SecureRandom secureRandom = new SecureRandom();

    @Value("${auth.captcha.length:4}")
    private int captchaLength;

    @Value("${auth.captcha.expire-seconds:120}")
    private long expireSeconds;

    @Value("${auth.captcha.generate-per-minute:60}")
    private int generatePerMinute;

    /**
     * Limit how many challenges one client can request per minute to prevent Redis/CPU abuse.
     *
     * @param clientIp client IP address (falls back to "unknown")
     * @return true when the client is still within the quota
     */
    public boolean tryAcquireGenerationQuota(String clientIp) {
        if (generatePerMinute <= 0) {
            return true;
        }
        String ip = clientIp == null || clientIp.isBlank() ? "unknown" : clientIp.trim();
        String key = GENERATE_LIMIT_KEY_PREFIX + ip;
        Long count = redisTemplate.opsForValue().increment(key);
        if (count != null && count == 1L) {
            redisTemplate.expire(key, 60, TimeUnit.SECONDS);
        }
        return count == null || count <= generatePerMinute;
    }

    /**
     * Generate a new image challenge and remember its answer in Redis.
     */
    public CaptchaResponse createCaptcha() {
        String code = generateCode();
        String captchaId = UUID.randomUUID().toString().replace("-", "");
        byte[] png = renderPng(code);

        redisTemplate.opsForValue().set(
                CAPTCHA_KEY_PREFIX + captchaId,
                code.toLowerCase(),
                expireSeconds,
                TimeUnit.SECONDS
        );

        String image = "data:image/png;base64," + Base64.getEncoder().encodeToString(png);
        return new CaptchaResponse(captchaId, image);
    }

    /**
     * Verify a captcha answer. The challenge is consumed on the first verification attempt
     * (whether it succeeds or not) so a single image cannot be brute-forced.
     *
     * @param captchaId   challenge id returned by {@link #createCaptcha()}
     * @param captchaCode user-entered text (case-insensitive)
     * @return true only when the id exists and the answer matches
     */
    public boolean verify(String captchaId, String captchaCode) {
        if (captchaId == null || captchaId.isBlank() || captchaCode == null || captchaCode.isBlank()) {
            return false;
        }
        try {
            String expected = redisTemplate.opsForValue().getAndDelete(CAPTCHA_KEY_PREFIX + captchaId.trim());
            return expected != null && expected.equalsIgnoreCase(captchaCode.trim());
        } catch (Exception e) {
            log.error("Captcha verification failed due to storage error", e);
            return false;
        }
    }

    private String generateCode() {
        StringBuilder code = new StringBuilder(captchaLength);
        for (int i = 0; i < captchaLength; i++) {
            code.append(ALPHABET[secureRandom.nextInt(ALPHABET.length)]);
        }
        return code.toString();
    }

    private byte[] renderPng(String code) {
        BufferedImage image = new BufferedImage(IMAGE_WIDTH, IMAGE_HEIGHT, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = image.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
            g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);

            // Dark blue background matching the login modal theme.
            g.setPaint(new GradientPaint(
                    0, 0, new Color(8, 22, 38),
                    IMAGE_WIDTH, IMAGE_HEIGHT, new Color(16, 42, 62)
            ));
            g.fillRect(0, 0, IMAGE_WIDTH, IMAGE_HEIGHT);

            drawNoise(g);

            int slotWidth = (IMAGE_WIDTH - 12) / code.length();
            Font baseFont = new Font(Font.SANS_SERIF, Font.BOLD, FONT_SIZE);
            for (int i = 0; i < code.length(); i++) {
                AffineTransform original = g.getTransform();
                int centerX = 6 + i * slotWidth + slotWidth / 2;
                int centerY = IMAGE_HEIGHT / 2;
                double angle = Math.toRadians(-16 + secureRandom.nextInt(33));
                int x = 6 + i * slotWidth + (slotWidth - FONT_SIZE) / 2 + secureRandom.nextInt(4) - 2;
                int baseline = centerY + FONT_SIZE / 3 + secureRandom.nextInt(5) - 2;

                g.rotate(angle, centerX, centerY);
                g.setFont(baseFont.deriveFont((float) (FONT_SIZE - secureRandom.nextInt(3))));
                g.setColor(new Color(
                        135 + secureRandom.nextInt(85),
                        200 + secureRandom.nextInt(55),
                        210 + secureRandom.nextInt(45)
                ));
                g.drawString(String.valueOf(code.charAt(i)), x, baseline);
                g.setTransform(original);
            }

            drawForegroundLines(g);
        } finally {
            g.dispose();
        }

        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            if (!ImageIO.write(image, "png", out)) {
                throw new IllegalStateException("PNG image writer is not available");
            }
            return out.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException("Failed to encode captcha image", e);
        }
    }

    private void drawNoise(Graphics2D g) {
        for (int i = 0; i < NOISE_LINES; i++) {
            g.setColor(new Color(
                    70 + secureRandom.nextInt(120),
                    150 + secureRandom.nextInt(80),
                    170 + secureRandom.nextInt(80),
                    45 + secureRandom.nextInt(45)
            ));
            g.setStroke(new BasicStroke(0.8f + secureRandom.nextFloat() * 1.2f));
            g.draw(new CubicCurve2D.Double(
                    secureRandom.nextInt(20), secureRandom.nextInt(IMAGE_HEIGHT),
                    30 + secureRandom.nextInt(40), -10 + secureRandom.nextInt(IMAGE_HEIGHT + 20),
                    70 + secureRandom.nextInt(40), -10 + secureRandom.nextInt(IMAGE_HEIGHT + 20),
                    IMAGE_WIDTH - secureRandom.nextInt(20), secureRandom.nextInt(IMAGE_HEIGHT)
            ));
        }
        for (int i = 0; i < NOISE_DOTS; i++) {
            g.setColor(new Color(
                    120 + secureRandom.nextInt(100),
                    180 + secureRandom.nextInt(70),
                    190 + secureRandom.nextInt(65),
                    70 + secureRandom.nextInt(90)
            ));
            int size = 1 + secureRandom.nextInt(2);
            g.fillOval(secureRandom.nextInt(IMAGE_WIDTH), secureRandom.nextInt(IMAGE_HEIGHT), size, size);
        }
    }

    private void drawForegroundLines(Graphics2D g) {
        for (int i = 0; i < 2; i++) {
            g.setColor(new Color(170, 225, 235, 70 + secureRandom.nextInt(50)));
            g.setStroke(new BasicStroke(0.9f + secureRandom.nextFloat() * 0.8f));
            g.draw(new CubicCurve2D.Double(
                    0, 8 + secureRandom.nextInt(IMAGE_HEIGHT - 16),
                    40 + secureRandom.nextInt(20), secureRandom.nextInt(IMAGE_HEIGHT),
                    80 + secureRandom.nextInt(20), secureRandom.nextInt(IMAGE_HEIGHT),
                    IMAGE_WIDTH, 8 + secureRandom.nextInt(IMAGE_HEIGHT - 16)
            ));
        }
    }
}
