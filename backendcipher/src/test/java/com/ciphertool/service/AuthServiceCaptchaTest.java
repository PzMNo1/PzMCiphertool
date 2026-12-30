package com.ciphertool.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AuthServiceCaptchaTest {

    private StringRedisTemplate redisTemplate;
    private ValueOperations<String, String> valueOps;
    private SmsService smsService;
    private CaptchaService captchaService;
    private AuthService authService;

    @SuppressWarnings("unchecked")
    @BeforeEach
    void setUp() {
        redisTemplate = mock(StringRedisTemplate.class);
        valueOps = mock(ValueOperations.class);
        when(redisTemplate.opsForValue()).thenReturn(valueOps);
        smsService = mock(SmsService.class);
        captchaService = mock(CaptchaService.class);
        authService = new AuthService(redisTemplate, smsService, captchaService);
        ReflectionTestUtils.setField(authService, "codeLength", 6);
        ReflectionTestUtils.setField(authService, "expireMinutes", 5);
        ReflectionTestUtils.setField(authService, "sendIntervalSeconds", 60);
        ReflectionTestUtils.setField(authService, "maxSendPerHour", 5);
        ReflectionTestUtils.setField(authService, "sessionExpireHours", 168L);
    }

    @Test
    void invalidPhoneIsRejectedBeforeCaptcha() {
        String error = authService.sendCode("12345", "id", 100);
        assertEquals("手机号格式不正确", error);
        verify(captchaService, never()).verify(anyString(), anyInt());
        verify(smsService, never()).sendSmsCode(anyString(), anyString());
    }

    @Test
    void missingCaptchaFieldsAreRejectedWithSliderHint() {
        assertEquals("请完成滑块验证", authService.sendCode("13800138000", null, 100));
        assertEquals("请完成滑块验证", authService.sendCode("13800138000", "id", null));
        verify(captchaService, never()).verify(anyString(), anyInt());
        verify(redisTemplate, never()).hasKey(anyString());
        verify(smsService, never()).sendSmsCode(anyString(), anyString());
    }

    @Test
    void wrongSliderOffsetIsRejectedWithoutCallingSms() {
        when(captchaService.verify("captcha-id", 100)).thenReturn(false);

        String error = authService.sendCode("13800138000", "captcha-id", 100);

        assertEquals("滑块验证失败，请重试", error);
        verify(captchaService).verify("captcha-id", 100);
        verify(redisTemplate, never()).hasKey(anyString());
        verify(smsService, never()).sendSmsCode(anyString(), anyString());
    }

    @Test
    void validCaptchaStillRespectsPhoneSendLock() {
        when(captchaService.verify("captcha-id", 100)).thenReturn(true);
        when(redisTemplate.hasKey("auth:lock:13800138000")).thenReturn(true);
        when(redisTemplate.getExpire("auth:lock:13800138000", TimeUnit.SECONDS)).thenReturn(42L);

        String error = authService.sendCode("13800138000", "captcha-id", 100);

        assertEquals("发送过于频繁，请42秒后重试", error);
        verify(smsService, never()).sendSmsCode(anyString(), anyString());
    }

    @Test
    void validCaptchaAllowsSmsWhenNoLimitsApply() {
        when(captchaService.verify("captcha-id", 100)).thenReturn(true);
        when(redisTemplate.hasKey("auth:lock:13800138000")).thenReturn(false);
        when(valueOps.get("auth:limit:13800138000")).thenReturn(null);
        when(smsService.sendSmsCode(eq("13800138000"), anyString())).thenReturn(true);

        String error = authService.sendCode("13800138000", "captcha-id", 100);

        assertNull(error);
        verify(smsService).sendSmsCode(eq("13800138000"), anyString());
        verify(valueOps).set(eq("auth:code:13800138000"), anyString(), eq(5L), eq(TimeUnit.MINUTES));
        verify(valueOps).set(eq("auth:lock:13800138000"), eq("1"), eq(60L), eq(TimeUnit.SECONDS));
        verify(valueOps).set(eq("auth:limit:13800138000"), eq("1"), eq(1L), eq(TimeUnit.HOURS));
    }

    @Test
    void failedSmsReturnsErrorAndKeepsCaptchaConsumed() {
        when(captchaService.verify("captcha-id", 100)).thenReturn(true);
        when(redisTemplate.hasKey("auth:lock:13800138000")).thenReturn(false);
        when(valueOps.get("auth:limit:13800138000")).thenReturn(null);
        when(smsService.sendSmsCode(eq("13800138000"), anyString())).thenReturn(false);

        String error = authService.sendCode("13800138000", "captcha-id", 100);

        assertEquals("短信发送失败，请稍后重试", error);
        verify(valueOps, never()).set(eq("auth:code:13800138000"), anyString(), anyLong(), any(TimeUnit.class));
        verify(valueOps, never()).set(eq("auth:lock:13800138000"), anyString(), anyLong(), any(TimeUnit.class));
    }
}
