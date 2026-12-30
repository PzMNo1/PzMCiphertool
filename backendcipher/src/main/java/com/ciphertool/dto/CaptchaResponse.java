package com.ciphertool.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Graphical captcha challenge returned to the login page.
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class CaptchaResponse {

    private String captchaId;

    /** PNG image encoded as a data URL (image/png;base64,...). */
    private String image;
}
