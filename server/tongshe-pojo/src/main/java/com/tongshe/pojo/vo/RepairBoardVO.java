package com.tongshe.pojo.vo;

import java.time.Instant;
import java.util.List;

/** {@code open} by updatedAt desc; {@code done} the 20 most recently closed DONE tickets; cancelled ones are not here. */
public record RepairBoardVO(List<RepairCardVO> open, List<RepairCardVO> done, LatestNote latestNote) {

    public record LatestNote(long repairId, String repairTitle, String actorName, String note, Instant createdAt) {
    }
}
