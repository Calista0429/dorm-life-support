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
public class RepairUpdate {
    private Long id;
    private Long roomId;
    private Long repairId;
    private Long actorId;
    private RepairStatus fromStatus;
    private RepairStatus toStatus;
    private String note;
    private Instant createdAt;
    /** Read-only join columns: the actor's name, and the ticket's title for the board's latest note. */
    private String actorName;
    private String repairTitle;
}
