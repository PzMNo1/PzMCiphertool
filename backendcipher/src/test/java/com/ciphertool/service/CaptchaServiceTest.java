package com.ciphertool.service;

import com.ciphertool.dto.CaptchaResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.test.util.ReflectionTestUtils;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.util.Base64;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CaptchaServiceTest {

    private StringRedisTemplate redisTemplate;
    private ValueOperations<String, String> valueOps;
    private CaptchaService captchaService;

    @SuppressWarnings("unchecked")
    @BeforeEach
    void setUp() {
        redisTemplate = mock(StringRedisTemplate.class);
        valueOps = mock(ValueOperations.class);
        when(redisTemplate.opsForValue()).thenReturn(valueOps);
        captchaService = new CaptchaService(redisTemplate);
        ReflectionTestUtils.setField(captchaService, "expireSeconds", 120L);
        ReflectionTestUtils.setField(captchaService, "generatePerMinute", 60);
        ReflectionTestUtils.setField(captchaService, "tolerance", 3);
    }

    @Test
    void createCaptchaStoresTargetAndReturnsBackgroundAndPiecePng() throws Exception {
        CaptchaResponse response = captchaService.createCaptcha();

        assertNotNull(response.getCaptchaId());
        assertEquals(32, response.getCaptchaId().length());
        assertEquals(300, response.getImageWidth());
        assertEquals(150, response.getImageHeight());
        assertEquals(56, response.getPieceSize());
        assertEquals(244, response.getMaxOffset());
        assertTrue(response.getPieceY() >= 14 && response.getPieceY() <= 80);

        assertTrue(response.getImage().startsWith("data:image/png;base64,"));
        assertTrue(response.getPieceImage().startsWith("data:image/png;base64,"));

        BufferedImage background = decode(response.getImage());
        assertNotNull(background);
        assertEquals(300, background.getWidth());
        assertEquals(150, background.getHeight());
        BufferedImage piece = decode(response.getPieceImage());
        assertNotNull(piece);
        assertEquals(56, piece.getWidth());
        assertEquals(56, piece.getHeight());

        ArgumentCaptor<String> keyCaptor = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<String> targetCaptor = ArgumentCaptor.forClass(String.class);
        verify(valueOps).set(keyCaptor.capture(), targetCaptor.capture(), eq(120L), eq(TimeUnit.SECONDS));
        assertEquals("auth:captcha:" + response.getCaptchaId(), keyCaptor.getValue());
        int targetX = Integer.parseInt(targetCaptor.getValue());
        assertTrue(targetX >= 70 && targetX <= 224, "target must stay inside the image: " + targetX);
    }

    @Test
    void verifyChecksToleranceAndConsumesChallenge() {
        when(valueOps.getAndDelete("auth:captcha:abc"))
                .thenReturn("150", "147", "153", "146", (String) null);

        assertTrue(captchaService.verify("abc", 150));
        assertTrue(captchaService.verify("abc", 150));
        assertTrue(captchaService.verify("abc", 150));
        assertFalse(captchaService.verify("abc", 150));
        assertFalse(captchaService.verify("abc", 150));
    }

    @Test
    void verifyRejectsOutOfRangeOffset() {
        when(valueOps.getAndDelete("auth:captcha:range")).thenReturn("150", "150");
        assertFalse(captchaService.verify("range", -1));
        assertFalse(captchaService.verify("range", 245));
    }

    @Test
    void verifyRejectsBlankInputWithoutTouchingRedis() {
        assertFalse(captchaService.verify(null, 100));
        assertFalse(captchaService.verify("", 100));
        assertFalse(captchaService.verify("abc", null));
        verify(valueOps, never()).getAndDelete(anyString());
    }

    @Test
    void verifyFailsClosedWhenRedisThrows() {
        when(valueOps.getAndDelete(anyString())).thenThrow(new RuntimeException("redis down"));
        assertFalse(captchaService.verify("abc", 100));
    }

    @Test
    void generationQuotaCountsPerIpAndExpiresCounter() {
        when(valueOps.increment("auth:captcha:gen:1.2.3.4")).thenReturn(1L, 61L);
        when(valueOps.increment("auth:captcha:gen:5.6.7.8")).thenReturn(1L);

        assertTrue(captchaService.tryAcquireGenerationQuota("1.2.3.4"));
        verify(redisTemplate).expire("auth:captcha:gen:1.2.3.4", 60, TimeUnit.SECONDS);
        assertFalse(captchaService.tryAcquireGenerationQuota("1.2.3.4"));
        assertTrue(captchaService.tryAcquireGenerationQuota("5.6.7.8"));
    }

    @Test
    void generationQuotaDisabledWhenLimitIsZero() {
        ReflectionTestUtils.setField(captchaService, "generatePerMinute", 0);
        assertTrue(captchaService.tryAcquireGenerationQuota("1.2.3.4"));
        verify(valueOps, never()).increment(anyString());
    }

    private BufferedImage decode(String dataUrl) throws Exception {
        byte[] png = Base64.getDecoder().decode(dataUrl.substring("data:image/png;base64,".length()));
        assertEquals((byte) 0x89, png[0]);
        assertEquals('P', png[1]);
        assertEquals('N', png[2]);
        assertEquals('G', png[3]);
        return ImageIO.read(new ByteArrayInputStream(png));
    }
}
