package com.ciphertool.service.impl;

import java.util.ArrayList;
import java.util.List;

/**
 * 提示词扩写结果：最终提示词 + super-agent 选中的模板 id 与参考图 URL。
 * 参考图来自提示词库模板（公开的 gpt-image 来源），仅用于文生图时附加给上游做风格/构图参考。
 */
public class ImagePromptEnhancement {

    private final String prompt;
    private final List<String> referenceImageUrls;
    private final List<String> templateIds;

    public ImagePromptEnhancement(String prompt, List<String> referenceImageUrls, List<String> templateIds) {
        this.prompt = prompt == null ? "" : prompt;
        this.referenceImageUrls = referenceImageUrls == null
                ? List.of()
                : List.copyOf(new ArrayList<>(referenceImageUrls));
        this.templateIds = templateIds == null ? List.of() : List.copyOf(new ArrayList<>(templateIds));
    }

    public static ImagePromptEnhancement textOnly(String prompt) {
        return new ImagePromptEnhancement(prompt, List.of(), List.of());
    }

    public String getPrompt() {
        return prompt;
    }

    public List<String> getReferenceImageUrls() {
        return referenceImageUrls;
    }

    public List<String> getTemplateIds() {
        return templateIds;
    }
}
