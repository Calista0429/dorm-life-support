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
public class RepairPhoto {
    private Long id;
    private Long repairId;
    private Long attachmentId;
    private Instant createdAt;
}
