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
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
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
        ReflectionTestUtils.setField(captchaService, "captchaLength", 4);
        ReflectionTestUtils.setField(captchaService, "expireSeconds", 120L);
        ReflectionTestUtils.setField(captchaService, "generatePerMinute", 60);
    }

    @Test
    void createCaptchaStoresAnswerAndReturnsPngDataUrl() throws Exception {
        CaptchaResponse response = captchaService.createCaptcha();

        assertNotNull(response.getCaptchaId());
        assertEquals(32, response.getCaptchaId().length());
        assertTrue(response.getImage().startsWith("data:image/png;base64,"));

        byte[] png = Base64.getDecoder().decode(response.getImage().substring("data:image/png;base64,".length()));
        assertEquals((byte) 0x89, png[0]);
        assertEquals('P', png[1]);
        assertEquals('N', png[2]);
        assertEquals('G', png[3]);
        BufferedImage image = ImageIO.read(new ByteArrayInputStream(png));
        assertNotNull(image);
        assertEquals(132, image.getWidth());
        assertEquals(44, image.getHeight());

        ArgumentCaptor<String> keyCaptor = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<String> answerCaptor = ArgumentCaptor.forClass(String.class);
        verify(valueOps).set(keyCaptor.capture(), answerCaptor.capture(), eq(120L), eq(TimeUnit.SECONDS));
        assertEquals("auth:captcha:" + response.getCaptchaId(), keyCaptor.getValue());
        String answer = answerCaptor.getValue();
        assertEquals(4, answer.length());
        assertTrue(answer.matches("[2-9a-hj-np-z]+"), "answer should be lowercase and avoid ambiguous characters: " + answer);
    }

    @Test
    void verifyIsCaseInsensitiveAndConsumesChallenge() {
        when(valueOps.getAndDelete("auth:captcha:abc")).thenReturn("a7k9", (String) null);

        assertTrue(captchaService.verify("abc", " A7K9 "));
        assertFalse(captchaService.verify("abc", "A7K9"));
        assertFalse(captchaService.verify("missing", "A7K9"));
    }

    @Test
    void verifyRejectsBlankInputWithoutTouchingRedis() {
        assertFalse(captchaService.verify(null, "A7K9"));
        assertFalse(captchaService.verify("", "A7K9"));
        assertFalse(captchaService.verify("abc", ""));
        verify(valueOps, never()).getAndDelete(anyString());
    }

    @Test
    void verifyFailsClosedWhenRedisThrows() {
        when(valueOps.getAndDelete(anyString())).thenThrow(new RuntimeException("redis down"));
        assertFalse(captchaService.verify("abc", "A7K9"));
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
}
