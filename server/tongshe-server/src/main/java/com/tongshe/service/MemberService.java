package com.tongshe.service;

import com.tongshe.pojo.vo.BlockerVO;
import com.tongshe.pojo.vo.RoomVO;
import com.tongshe.pojo.vo.TemporaryPasswordVO;

import java.util.List;

/** Member management in the room of the current request (see {@code RoomContext}). */
public interface MemberService {

    /** Why the user isn't settled; empty means settled. The user themself or the ADMIN may ask. */
    List<BlockerVO> blockers(long userId);

    /** The caller leaves the room. */
    void leave();

    /** The ADMIN removes a settled member. */
    RoomVO remove(long userId);

    /** The ADMIN hands the role over to another member and becomes a MEMBER. */
    RoomVO makeAdmin(long userId);

    /** The ADMIN sets a one-time password for a member, who must change it at the next sign-in. */
    TemporaryPasswordVO resetPassword(long userId);
}
