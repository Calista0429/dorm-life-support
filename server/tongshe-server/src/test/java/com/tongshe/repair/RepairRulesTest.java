package com.tongshe.repair;

import com.tongshe.pojo.entity.RepairTicket;
import com.tongshe.pojo.enums.RepairStatus;
import com.tongshe.pojo.vo.RepairPermissionsVO;
import com.tongshe.service.impl.RepairRules;
import org.junit.jupiter.api.Test;

import java.util.Set;

import static com.tongshe.pojo.enums.RepairStatus.*;
import static org.assertj.core.api.Assertions.assertThat;

class RepairRulesTest {

    private static final Set<String> EDGES = Set.of("SUBMITTED>ACCEPTED", "ACCEPTED>IN_PROGRESS",
            "IN_PROGRESS>REVIEW", "REVIEW>DONE", "REVIEW>IN_PROGRESS", "SUBMITTED>CANCELLED", "ACCEPTED>CANCELLED",
            "IN_PROGRESS>CANCELLED", "REVIEW>CANCELLED");

    private static String key(RepairStatus from, RepairStatus to) {
        return from + ">" + to;
    }

    private static RepairPermissionsVO perms(RepairStatus s, boolean reviewer, int photos, boolean costs) {
        RepairTicket t = new RepairTicket();
        t.setStatus(s);
        return RepairRules.permissions(t, reviewer, photos, costs);
    }

    @Test
    void isEdge_exhaustiveOverAllPairs() {
        for (RepairStatus from : values()) {
            for (RepairStatus to : values()) {
                assertThat(RepairRules.isEdge(from, to)).as(key(from, to)).isEqualTo(EDGES.contains(key(from, to)));
            }
        }
    }

    @Test
    void needsReviewer_exactlyDoneReopenAndWithdraw() {
        for (RepairStatus from : values()) {
            for (RepairStatus to : values()) {
                boolean expected = (from == REVIEW && (to == DONE || to == IN_PROGRESS)) || to == CANCELLED;
                assertThat(RepairRules.needsReviewer(from, to)).as(key(from, to)).isEqualTo(expected);
            }
        }
    }

    @Test
    void needsReason_exactlyReopenAndWithdraw() {
        for (RepairStatus from : values()) {
            for (RepairStatus to : values()) {
                boolean expected = (from == REVIEW && to == IN_PROGRESS) || to == CANCELLED;
                assertThat(RepairRules.needsReason(from, to)).as(key(from, to)).isEqualTo(expected);
            }
        }
    }

    @Test
    void isOpen_notDoneNotCancelled() {
        assertThat(RepairRules.isOpen(SUBMITTED)).isTrue();
        assertThat(RepairRules.isOpen(ACCEPTED)).isTrue();
        assertThat(RepairRules.isOpen(IN_PROGRESS)).isTrue();
        assertThat(RepairRules.isOpen(REVIEW)).isTrue();
        assertThat(RepairRules.isOpen(DONE)).isFalse();
        assertThat(RepairRules.isOpen(CANCELLED)).isFalse();
    }

    @Test
    void permissions_submittedNonReviewer() {
        RepairPermissionsVO p = perms(SUBMITTED, false, 0, false);
        assertThat(p.canAdvance()).isTrue();
        assertThat(p.canReview()).isFalse();
        assertThat(p.canWithdraw()).isFalse();
        assertThat(p.canAddNote()).isTrue();
        assertThat(p.canEditAssignee()).isTrue();
        assertThat(p.canAddPhoto()).isTrue();
        assertThat(p.canRecordCost()).isTrue();
    }

    @Test
    void permissions_reviewStateReviewer() {
        RepairPermissionsVO p = perms(REVIEW, true, 0, false);
        assertThat(p.canReview()).isTrue();
        assertThat(p.canAdvance()).isFalse();
        assertThat(p.canWithdraw()).isTrue();
    }

    @Test
    void permissions_reviewStateNonReviewer_cannotReview() {
        assertThat(perms(REVIEW, false, 0, false).canReview()).isFalse();
    }

    @Test
    void permissions_linkedCostsBlockWithdraw() {
        RepairPermissionsVO p = perms(IN_PROGRESS, true, 0, true);
        assertThat(p.canWithdraw()).isFalse();
        assertThat(p.hasLinkedCosts()).isTrue();
    }

    @Test
    void permissions_done_onlyRecordCost() {
        RepairPermissionsVO p = perms(DONE, true, 0, false);
        assertThat(p).isEqualTo(new RepairPermissionsVO(false, false, false, false, false, false, false, true));
    }

    @Test
    void permissions_cancelled_everythingFalse() {
        assertThat(perms(CANCELLED, true, 0, false))
                .isEqualTo(new RepairPermissionsVO(false, false, false, false, false, false, false, false));
    }

    @Test
    void permissions_sixPhotos_cannotAddMore() {
        assertThat(perms(IN_PROGRESS, false, 6, false).canAddPhoto()).isFalse();
        assertThat(perms(IN_PROGRESS, false, 5, false).canAddPhoto()).isTrue();
    }
}
