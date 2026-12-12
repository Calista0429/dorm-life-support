package com.tongshe.service;

import com.tongshe.pojo.dto.JoinDTO;
import com.tongshe.pojo.vo.JoinResultVO;
import com.tongshe.pojo.vo.InvitePreviewVO;
import com.tongshe.pojo.vo.InviteVO;

public interface InviteService {

    /** Admin only. Revokes the room's previous codes and issues a new one. */
    InviteVO create(long userId);

    /** Admin only. The valid code of the room, or null. */
    InviteVO current();

    InvitePreviewVO preview(String code);

    /** {@code userId} is the authenticated caller or null. With a caller the body is ignored. */
    JoinResultVO join(String code, Long userId, JoinDTO dto);
}
