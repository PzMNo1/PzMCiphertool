package com.ciphertool.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Slider puzzle captcha challenge returned to the login page.
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class CaptchaResponse {

    private String captchaId;

    /** Background PNG with the puzzle cutout, encoded as a data URL. */
    private String image;

    /** Transparent puzzle piece PNG, encoded as a data URL. */
    private String pieceImage;

    private int imageWidth;

    private int imageHeight;

    private int pieceSize;

    /** Vertical position of the puzzle piece/hole in image pixels. */
    private int pieceY;

    /** Maximum horizontal offset of the piece in image pixels. */
    private int maxOffset;
}
