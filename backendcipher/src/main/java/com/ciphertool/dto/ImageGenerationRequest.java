package com.ciphertool.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class ImageGenerationRequest {
    @NotBlank(message = "图片生成提示不能为空")
    private String prompt;

    private String model;

    private String size;

    /**
     * 上游渲染质量档位：auto、low、medium、high、xhigh 或 max（gpt-image-2.5/2.6）。
     * 留空时使用后端默认值（image.quality）。
     */
    private String quality;

    /**
     * 上游输出分辨率档位：1k、2k 或 4k，仅在 size 为比例（如 3:4）时生效；
     * size 为精确像素（如 1024x1536）时上游忽略该字段。留空时使用后端默认值（image.resolution）。
     */
    private String resolution;

    @Min(value = 1, message = "图片数量至少为 1")
    @Max(value = 4, message = "图片数量最多为 4")
    private Integer n;

    /**
     * 可选参考图：data URL、http(s) URL 或纯 Base64。
     * 有值时走上游 /images/edits 做图生图，否则走 /images/generations。
     */
    private String referenceImage;
}
