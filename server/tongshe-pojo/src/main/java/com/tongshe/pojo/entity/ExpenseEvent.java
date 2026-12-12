package com.tongshe.pojo.entity;

import com.tongshe.pojo.enums.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ExpenseEvent {
    private Long id;
    private Long roomId;
    private Long expenseId;
    private Long actorId;
    private EventType type;
    /** JSON text, as stored. */
    private String payload;
    private Instant createdAt;
    /** Not a column: filled by queries that join `user`. */
    private String actorName;
    /** Not a column: filled by queries that join `expense`. */
    private String expenseTitle;
}
