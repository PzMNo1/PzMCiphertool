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
import java.awt.GradientPaint;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.Shape;
import java.awt.geom.Path2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

/**
 * Self-hosted slider puzzle captcha used before sending an SMS verification code.
 *
 * <p>Each challenge is stored in Redis with a short TTL, can be consumed only once,
 * and is verified by comparing the submitted piece offset with the stored hole position.</p>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class CaptchaService {

    private static final String CAPTCHA_KEY_PREFIX = "auth:captcha:";
    private static final String GENERATE_LIMIT_KEY_PREFIX = "auth:captcha:gen:";
    static final int IMAGE_WIDTH = 300;
    static final int IMAGE_HEIGHT = 150;
    static final int PIECE_SIZE = 56;
    static final int MAX_OFFSET = IMAGE_WIDTH - PIECE_SIZE;
    static final int MIN_TARGET_X = 70;
    static final int MAX_TARGET_X = IMAGE_WIDTH - PIECE_SIZE - 20;
    private static final int MIN_PIECE_Y = 14;
    private static final int MAX_PIECE_Y = IMAGE_HEIGHT - PIECE_SIZE - 14;

    private final StringRedisTemplate redisTemplate;
    private final SecureRandom secureRandom = new SecureRandom();

    @Value("${auth.captcha.expire-seconds:120}")
    private long expireSeconds;

    @Value("${auth.captcha.generate-per-minute:60}")
    private int generatePerMinute;

    @Value("${auth.captcha.tolerance:3}")
    private int tolerance;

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
     * Generate a new slider puzzle challenge and remember its target offset in Redis.
     */
    public CaptchaResponse createCaptcha() {
        int targetX = MIN_TARGET_X + secureRandom.nextInt(MAX_TARGET_X - MIN_TARGET_X + 1);
        int pieceY = MIN_PIECE_Y + secureRandom.nextInt(MAX_PIECE_Y - MIN_PIECE_Y + 1);

        BufferedImage background = renderBackground();
        Shape hole = createPieceShape(targetX, pieceY);
        BufferedImage piece = extractPiece(background, targetX, pieceY);
        drawHole(background, hole);

        String captchaId = UUID.randomUUID().toString().replace("-", "");
        redisTemplate.opsForValue().set(
                CAPTCHA_KEY_PREFIX + captchaId,
                String.valueOf(targetX),
                expireSeconds,
                TimeUnit.SECONDS
        );

        return new CaptchaResponse(
                captchaId,
                toPngDataUrl(background),
                toPngDataUrl(piece),
                IMAGE_WIDTH,
                IMAGE_HEIGHT,
                PIECE_SIZE,
                pieceY,
                MAX_OFFSET
        );
    }

    /**
     * Verify the submitted slider offset. The challenge is consumed on the first verification
     * attempt (whether it succeeds or not) so one puzzle cannot be brute-forced.
     *
     * @param captchaId challenge id returned by {@link #createCaptcha()}
     * @param offset    horizontal offset of the piece in image pixels
     * @return true only when the id exists and the offset matches within tolerance
     */
    public boolean verify(String captchaId, Integer offset) {
        if (captchaId == null || captchaId.isBlank() || offset == null) {
            return false;
        }
        try {
            String expected = redisTemplate.opsForValue().getAndDelete(CAPTCHA_KEY_PREFIX + captchaId.trim());
            if (expected == null) {
                return false;
            }
            int target = Integer.parseInt(expected);
            return offset >= 0 && offset <= MAX_OFFSET && Math.abs(offset - target) <= tolerance;
        } catch (Exception e) {
            log.error("Captcha verification failed due to storage error", e);
            return false;
        }
    }

    private BufferedImage renderBackground() {
        BufferedImage image = new BufferedImage(IMAGE_WIDTH, IMAGE_HEIGHT, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = image.createGraphics();
        try {
            applyRenderingHints(g);

            Color[][] palettes = {
                    {new Color(7, 22, 38), new Color(16, 54, 72)},
                    {new Color(10, 18, 44), new Color(28, 40, 88)},
                    {new Color(8, 30, 38), new Color(28, 66, 80)},
                    {new Color(18, 14, 42), new Color(36, 56, 94)}
            };
            Color[] palette = palettes[secureRandom.nextInt(palettes.length)];
            g.setPaint(new GradientPaint(0, 0, palette[0], IMAGE_WIDTH, IMAGE_HEIGHT, palette[1]));
            g.fillRect(0, 0, IMAGE_WIDTH, IMAGE_HEIGHT);

            Color[] accents = {
                    new Color(100, 255, 218), new Color(64, 224, 255), new Color(120, 140, 255),
                    new Color(255, 180, 90), new Color(190, 120, 255), new Color(80, 200, 255)
            };

            // Soft glow blobs give every puzzle a unique texture.
            for (int i = 0; i < 11; i++) {
                Color c = accents[secureRandom.nextInt(accents.length)];
                g.setColor(new Color(c.getRed(), c.getGreen(), c.getBlue(), 30 + secureRandom.nextInt(75)));
                int w = 36 + secureRandom.nextInt(110);
                int h = 30 + secureRandom.nextInt(90);
                g.fillOval(
                        secureRandom.nextInt(IMAGE_WIDTH) - w / 2,
                        secureRandom.nextInt(IMAGE_HEIGHT) - h / 2,
                        w, h
                );
            }

            // Thin rings.
            for (int i = 0; i < 4; i++) {
                Color c = accents[secureRandom.nextInt(accents.length)];
                g.setColor(new Color(c.getRed(), c.getGreen(), c.getBlue(), 50 + secureRandom.nextInt(80)));
                g.setStroke(new BasicStroke(1.5f + secureRandom.nextFloat() * 2f));
                int d = 26 + secureRandom.nextInt(70);
                g.drawOval(
                        secureRandom.nextInt(IMAGE_WIDTH) - d / 3,
                        secureRandom.nextInt(IMAGE_HEIGHT) - d / 3,
                        d, d
                );
            }

            // Diagonal light streaks.
            for (int i = 0; i < 5; i++) {
                Color c = accents[secureRandom.nextInt(accents.length)];
                g.setColor(new Color(c.getRed(), c.getGreen(), c.getBlue(), 35 + secureRandom.nextInt(70)));
                g.setStroke(new BasicStroke(1f + secureRandom.nextFloat() * 3f));
                int x1 = secureRandom.nextInt(IMAGE_WIDTH);
                int y1 = secureRandom.nextInt(IMAGE_HEIGHT);
                g.drawLine(x1, y1, x1 + secureRandom.nextInt(160) - 80, y1 + secureRandom.nextInt(120) - 60);
            }

            // Small sparkles.
            for (int i = 0; i < 90; i++) {
                g.setColor(new Color(
                        210 + secureRandom.nextInt(45),
                        235 + secureRandom.nextInt(20),
                        255,
                        40 + secureRandom.nextInt(130)
                ));
                int size = 1 + secureRandom.nextInt(2);
                g.fillOval(secureRandom.nextInt(IMAGE_WIDTH), secureRandom.nextInt(IMAGE_HEIGHT), size, size);
            }
        } finally {
            g.dispose();
        }
        return image;
    }

    private Shape createPieceShape(double x, double y) {
        Path2D.Double path = new Path2D.Double();
        path.moveTo(x + 18, y + 6);
        path.curveTo(x + 18, y, x + 34, y, x + 34, y + 6);
        path.lineTo(x + 44, y + 6);
        path.quadTo(x + 48, y + 6, x + 48, y + 10);
        path.lineTo(x + 48, y + 20);
        path.curveTo(x + 56, y + 20, x + 56, y + 36, x + 48, y + 36);
        path.lineTo(x + 48, y + 46);
        path.quadTo(x + 48, y + 50, x + 44, y + 50);
        path.lineTo(x + 8, y + 50);
        path.quadTo(x + 4, y + 50, x + 4, y + 46);
        path.lineTo(x + 4, y + 10);
        path.quadTo(x + 4, y + 6, x + 8, y + 6);
        path.closePath();
        return path;
    }

    private BufferedImage extractPiece(BufferedImage background, int targetX, int pieceY) {
        BufferedImage piece = new BufferedImage(PIECE_SIZE, PIECE_SIZE, BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = piece.createGraphics();
        try {
            applyRenderingHints(g);
            Shape localShape = createPieceShape(0, 0);
            g.setClip(localShape);
            g.drawImage(background, -targetX, -pieceY, null);
            g.setClip(null);
            g.setColor(new Color(205, 255, 255, 215));
            g.setStroke(new BasicStroke(1.6f));
            g.draw(localShape);
        } finally {
            g.dispose();
        }
        return piece;
    }

    private void drawHole(BufferedImage background, Shape hole) {
        Graphics2D g = background.createGraphics();
        try {
            applyRenderingHints(g);
            g.setColor(new Color(3, 10, 20, 190));
            g.fill(hole);
            g.setColor(new Color(64, 224, 255, 55));
            g.setStroke(new BasicStroke(3.5f));
            g.draw(hole);
            g.setColor(new Color(100, 255, 218, 175));
            g.setStroke(new BasicStroke(1.6f));
            g.draw(hole);
        } finally {
            g.dispose();
        }
    }

    private void applyRenderingHints(Graphics2D g) {
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
    }

    private String toPngDataUrl(BufferedImage image) {
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            if (!ImageIO.write(image, "png", out)) {
                throw new IllegalStateException("PNG image writer is not available");
            }
            return "data:image/png;base64," + Base64.getEncoder().encodeToString(out.toByteArray());
        } catch (IOException e) {
            throw new IllegalStateException("Failed to encode captcha image", e);
        }
    }
}
