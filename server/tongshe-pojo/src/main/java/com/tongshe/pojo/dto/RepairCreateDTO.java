package com.tongshe.pojo.dto;

import java.util.List;

public record RepairCreateDTO(String title, String location, String description, List<Long> photoAttachmentIds) {
}
