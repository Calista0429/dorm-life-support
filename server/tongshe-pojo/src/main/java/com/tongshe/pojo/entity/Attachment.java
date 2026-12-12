package com.tongshe.pojo.entity;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Attachment {
    private Long id;
    private Long roomId;
    private String objectKey;
    private String fileName;
    private String contentType;
    private Long size;
    private Long uploadedBy;
    private Instant createdAt;
}
