package com.ciphertool.controller;

import com.ciphertool.dto.ApiResponse;
import com.ciphertool.dto.CaptchaResponse;
import com.ciphertool.dto.DeveloperLoginRequest;
import com.ciphertool.dto.LoginRequest;
import com.ciphertool.dto.LoginResponse;
import com.ciphertool.dto.SendCodeRequest;
import com.ciphertool.service.AuthService;
import com.ciphertool.service.CaptchaService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.web.bind.annotation.*;

/**
 * Auth Controller
 */
@Slf4j
@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;
    private final CaptchaService captchaService;

    /**
     * Create a graphical captcha challenge for sending an SMS code
     */
    @GetMapping("/captcha")
    public ApiResponse<CaptchaResponse> captcha(HttpServletRequest request, HttpServletResponse response) {
        response.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
        response.setHeader("Pragma", "no-cache");

        String clientIp = resolveClientIp(request);
        if (!captchaService.tryAcquireGenerationQuota(clientIp)) {
            return ApiResponse.error("请求过于频繁，请稍后再试");
        }
        return ApiResponse.success("OK", captchaService.createCaptcha());
    }

    /**
     * Send verification code
     */
    @PostMapping("/send-code")
    public ApiResponse<Void> sendCode(@Valid @RequestBody SendCodeRequest request) {
        log.debug("Send code request: phone={}", maskPhone(request.getPhone()));

        String error = authService.sendCode(request.getPhone(), request.getCaptchaId(), request.getCaptchaCode());

        if (error != null) {
            return ApiResponse.error(error);
        }

        return ApiResponse.success("验证码已发送");
    }

    /**
     * Login with verification code
     */
    @PostMapping("/login")
    public ApiResponse<LoginResponse> login(@Valid @RequestBody LoginRequest request) {
        log.debug("Login request: phone={}", maskPhone(request.getPhone()));

        LoginResponse response = authService.verifyLogin(request.getPhone(), request.getCode());

        if (response == null) {
            return ApiResponse.error("验证码错误或已过期");
        }

        return ApiResponse.success("登录成功", response);
    }

    /**
     * Login with developer account
     */
    @PostMapping("/developer-login")
    public ApiResponse<LoginResponse> developerLogin(@Valid @RequestBody DeveloperLoginRequest request) {
        log.debug("Developer login request: account={}", request.getAccount());

        LoginResponse response = authService.verifyDeveloperLogin(request.getAccount(), request.getPassword());

        if (response == null) {
            return ApiResponse.error("账号或密码错误");
        }

        return ApiResponse.success("登录成功", response);
    }

    /**
     * Health check
     */
    @GetMapping("/health")
    public ApiResponse<String> health() {
        return ApiResponse.success("OK", "Service is running");
    }

    private String resolveClientIp(HttpServletRequest request) {
        String realIp = request.getHeader("X-Real-IP");
        if (realIp != null && !realIp.isBlank()) {
            return realIp.trim();
        }
        return request.getRemoteAddr();
    }

    private String maskPhone(String phone) {
        String value = phone == null ? "" : phone.replaceAll("\\D", "");
        if (value.startsWith("0086")) {
            value = value.substring(4);
        } else if (value.length() == 13 && value.startsWith("86")) {
            value = value.substring(2);
        }
        if (value.length() != 11) {
            return phone;
        }
        return value.substring(0, 3) + "****" + value.substring(7);
    }
}
