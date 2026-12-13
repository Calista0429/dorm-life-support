package com.tongshe.service;

import com.tongshe.common.result.PageResult;
import com.tongshe.pojo.dto.RepairAssigneeDTO;
import com.tongshe.pojo.dto.RepairCreateDTO;
import com.tongshe.pojo.dto.RepairStatusDTO;
import com.tongshe.pojo.vo.RepairBoardVO;
import com.tongshe.pojo.vo.RepairCardVO;
import com.tongshe.pojo.vo.RepairDetailVO;

/** Repair tickets of the current room. */
public interface RepairService {

    RepairDetailVO create(RepairCreateDTO dto);

    /** NOT_FOUND when the ticket is not in the room. */
    RepairDetailVO detail(long id);

    RepairBoardVO board();

    /** DONE and CANCELLED tickets, newest closed first; VALIDATION for a bad page or pageSize. */
    PageResult<RepairCardVO> closed(Integer page, Integer pageSize);

    /** Q3-Q7: one status edge; INVALID_STATE, FORBIDDEN_ACTION, VALIDATION or REPAIR_UPDATED when it is refused. */
    RepairDetailVO changeStatus(long id, RepairStatusDTO dto);

    /** Q8, Q10: appends a timeline note to an open ticket. */
    RepairDetailVO addNote(long id, String note);

    /** Q1, Q8: sets or clears the technician's name and phone on an open ticket. */
    RepairDetailVO setAssignee(long id, RepairAssigneeDTO dto);

    /** Q8, Q9: attaches one more photo to an open ticket. */
    RepairDetailVO addPhoto(long id, Long attachmentId);
}
