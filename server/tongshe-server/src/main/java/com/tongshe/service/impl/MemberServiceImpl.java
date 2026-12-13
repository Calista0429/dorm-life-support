package com.tongshe.service.impl;

import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import com.tongshe.mapper.MemberBlockerMapper;
import com.tongshe.mapper.RoomMapper;
import com.tongshe.mapper.RoomMemberMapper;
import com.tongshe.mapper.UserMapper;
import com.tongshe.pojo.entity.RoomMember;
import com.tongshe.pojo.enums.Role;
import com.tongshe.pojo.vo.BlockerVO;
import com.tongshe.pojo.vo.RoomVO;
import com.tongshe.pojo.vo.TemporaryPasswordVO;
import com.tongshe.service.MemberService;
import com.tongshe.service.RoomService;
import com.tongshe.web.CurrentUser;
import com.tongshe.web.RoomContext;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Clock;
import java.util.List;

/**
 * M2-M6. Every change starts with the room lock and then re-reads membership and blockers, so it serializes with
 * expense creation (which takes the same lock before it checks participants).
 */
@Service
public class MemberServiceImpl implements MemberService {

    private final RoomMapper roomMapper;
    private final RoomMemberMapper memberMapper;
    private final MemberBlockerMapper blockerMapper;
    private final RoomService roomService;
    private final UserMapper userMapper;
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;
    private final SecureRandom random = new SecureRandom();

    public MemberServiceImpl(RoomMapper roomMapper, RoomMemberMapper memberMapper, MemberBlockerMapper blockerMapper,
                             RoomService roomService, UserMapper userMapper, PasswordEncoder passwordEncoder,
                             Clock clock) {
        this.roomMapper = roomMapper;
        this.memberMapper = memberMapper;
        this.blockerMapper = blockerMapper;
        this.roomService = roomService;
        this.userMapper = userMapper;
        this.passwordEncoder = passwordEncoder;
        this.clock = clock;
    }

    @Override
    @Transactional(readOnly = true)
    public List<BlockerVO> blockers(long userId) {
        if (userId != CurrentUser.id()) {
            RoomContext.requireAdmin();
        }
        return blockerMapper.findBlockers(RoomContext.roomId(), userId);
    }

    @Override
    @Transactional
    public void leave() {
        long roomId = RoomContext.roomId();
        roomMapper.lockById(roomId);
        RoomMember caller = requireCaller(roomId);
        if (caller.getRole() == Role.ADMIN) {
            throw new AppException(ErrorCode.INVALID_STATE, "Make someone else admin first.");
        }
        markLeft(roomId, caller.getUserId());
    }

    @Override
    @Transactional
    public RoomVO remove(long userId) {
        long roomId = RoomContext.roomId();
        roomMapper.lockById(roomId);
        RoomMember caller = requireAdminCaller(roomId);
        if (userId == caller.getUserId()) {
            throw new AppException(ErrorCode.INVALID_STATE, "You can't remove yourself.");
        }
        if (memberMapper.findActive(roomId, userId) == null) {
            throw new AppException(ErrorCode.NOT_FOUND);
        }
        markLeft(roomId, userId);
        return roomService.viewAs(Role.ADMIN);
    }

    @Override
    @Transactional
    public RoomVO makeAdmin(long userId) {
        long roomId = RoomContext.roomId();
        roomMapper.lockById(roomId);
        RoomMember caller = requireAdminCaller(roomId);
        if (userId == caller.getUserId()) {
            throw new AppException(ErrorCode.INVALID_STATE, "You are already the admin.");
        }
        RoomMember target = memberMapper.findActive(roomId, userId);
        if (target == null || target.getRole() != Role.MEMBER) {
            throw new AppException(ErrorCode.NOT_FOUND);
        }
        memberMapper.updateRole(roomId, userId, Role.ADMIN);
        memberMapper.updateRole(roomId, caller.getUserId(), Role.MEMBER);
        return roomService.viewAs(Role.MEMBER);
    }

    @Override
    @Transactional
    public TemporaryPasswordVO resetPassword(long userId) {
        long roomId = RoomContext.roomId();
        roomMapper.lockById(roomId);
        RoomMember caller = requireAdminCaller(roomId);
        if (userId == caller.getUserId()) {
            throw new AppException(ErrorCode.INVALID_STATE, "Change your own password on the Account page.");
        }
        if (memberMapper.findActive(roomId, userId) == null) {
            throw new AppException(ErrorCode.NOT_FOUND);
        }
        String temporary = TemporaryPasswords.generate(random);
        userMapper.updatePassword(userId, passwordEncoder.encode(temporary), true);
        return new TemporaryPasswordVO(temporary);
    }

    /** Under the room lock: the target must be settled, then they leave. */
    private void markLeft(long roomId, long userId) {
        if (!blockerMapper.findBlockers(roomId, userId).isEmpty()) {
            throw new AppException(ErrorCode.MEMBER_NOT_SETTLED);
        }
        if (memberMapper.markLeft(roomId, userId, clock.instant()) != 1) {
            throw new AppException(ErrorCode.NOT_FOUND);
        }
    }

    /** The caller's membership as it is now, not as the interceptor saw it before the lock. */
    private RoomMember requireCaller(long roomId) {
        RoomMember caller = memberMapper.findActive(roomId, CurrentUser.id());
        if (caller == null) {
            throw new AppException(ErrorCode.FORBIDDEN_ROOM);
        }
        return caller;
    }

    private RoomMember requireAdminCaller(long roomId) {
        RoomMember caller = requireCaller(roomId);
        if (caller.getRole() != Role.ADMIN) {
            throw new AppException(ErrorCode.FORBIDDEN_ACTION);
        }
        return caller;
    }
}
