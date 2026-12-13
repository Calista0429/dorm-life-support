package com.tongshe.service.impl;

import com.tongshe.pojo.entity.RepairTicket;
import com.tongshe.pojo.enums.RepairStatus;
import com.tongshe.pojo.vo.RepairPermissionsVO;

import java.util.Set;

import static com.tongshe.pojo.enums.RepairStatus.*;

/** The repair state machine and who may do what (Q3, Q4, Q5, Q11). Pure: no Spring, no database. */
public final class RepairRules {

    public static final int MAX_PHOTOS = 6;

    private static final Set<RepairStatus> ADVANCEABLE = Set.of(SUBMITTED, ACCEPTED, IN_PROGRESS);

    private RepairRules() {
    }

    /** Q3: the only legal transitions. */
    public static boolean isEdge(RepairStatus from, RepairStatus to) {
        return switch (from) {
            case SUBMITTED -> to == ACCEPTED || to == CANCELLED;
            case ACCEPTED -> to == IN_PROGRESS || to == CANCELLED;
            case IN_PROGRESS -> to == REVIEW || to == CANCELLED;
            case REVIEW -> to == DONE || to == IN_PROGRESS || to == CANCELLED;
            case DONE, CANCELLED -> false;
        };
    }

    /** Q4: accepting the work, reopening and withdrawing belong to the reporter or an admin. */
    public static boolean needsReviewer(RepairStatus from, RepairStatus to) {
        return to == CANCELLED || (from == REVIEW && (to == DONE || to == IN_PROGRESS));
    }

    /** Q5: reopening and withdrawing must say why. */
    public static boolean needsReason(RepairStatus from, RepairStatus to) {
        return to == CANCELLED || (from == REVIEW && to == IN_PROGRESS);
    }

    public static boolean isOpen(RepairStatus s) {
        return s != DONE && s != CANCELLED;
    }

    /** Q11. */
    public static RepairPermissionsVO permissions(RepairTicket t, boolean isReviewer, int photoCount,
                                                  boolean hasLinkedCosts) {
        RepairStatus s = t.getStatus();
        boolean open = isOpen(s);
        return new RepairPermissionsVO(
                ADVANCEABLE.contains(s),
                s == REVIEW && isReviewer,
                open && isReviewer && !hasLinkedCosts,
                hasLinkedCosts,
                open,
                open,
                open && photoCount < MAX_PHOTOS,
                s != CANCELLED);
    }
}
