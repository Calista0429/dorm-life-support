package com.tongshe.service;

import com.tongshe.common.result.PageResult;
import com.tongshe.pojo.dto.RepairCreateDTO;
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
}
