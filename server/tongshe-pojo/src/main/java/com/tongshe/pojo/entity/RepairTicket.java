package com.tongshe.pojo.entity;

import com.tongshe.pojo.enums.RepairStatus;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RepairTicket {
    private Long id;
    private Long roomId;
    private String code;
    private String title;
    private String location;
    private String description;
    private RepairStatus status;
    private Long reporterId;
    private String assigneeName;
    private String assigneePhone;
    private Instant createdAt;
    private Instant updatedAt;
    private Instant closedAt;
    /** Read-only join columns, filled by the board and closed-list queries only. */
    private String reporterName;
    private Boolean hasLinkedCost;
}
