package com.tongshe.service.impl;

import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import com.tongshe.mapper.RoomInviteMapper;
import com.tongshe.mapper.RoomMapper;
import com.tongshe.mapper.RoomMemberMapper;
import com.tongshe.mapper.UserMapper;
import com.tongshe.pojo.dto.JoinDTO;
import com.tongshe.pojo.entity.Room;
import com.tongshe.pojo.entity.RoomInvite;
import com.tongshe.pojo.entity.RoomMember;
import com.tongshe.pojo.entity.User;
import com.tongshe.pojo.enums.MemberStatus;
import com.tongshe.pojo.enums.Role;
import com.tongshe.pojo.vo.JoinResultVO;
import com.tongshe.pojo.vo.InvitePreviewVO;
import com.tongshe.pojo.vo.InviteVO;
import com.tongshe.pojo.vo.UserVO;
import com.tongshe.service.InviteService;
import com.tongshe.web.RoomContext;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.regex.Pattern;

@Service
public class InviteServiceImpl implements InviteService {

    static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    static final int CODE_LENGTH = 6;
    static final Duration VALIDITY = Duration.ofDays(7);
    private static final int MAX_CODE_ATTEMPTS = 5;
    private static final Pattern ACCOUNT = Pattern.compile("[A-Za-z0-9]{3,32}");
    private static final String INVITE_INVALID_MESSAGE = "This invite code is invalid or has expired.";

    private final SecureRandom random = new SecureRandom();

    private final RoomInviteMapper inviteMapper;
    private final RoomMapper roomMapper;
    private final RoomMemberMapper memberMapper;
    private final UserMapper userMapper;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final Clock clock;

    public InviteServiceImpl(RoomInviteMapper inviteMapper, RoomMapper roomMapper, RoomMemberMapper memberMapper,
                             UserMapper userMapper, PasswordEncoder passwordEncoder, JwtService jwtService,
                             Clock clock) {
        this.inviteMapper = inviteMapper;
        this.roomMapper = roomMapper;
        this.memberMapper = memberMapper;
        this.userMapper = userMapper;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.clock = clock;
    }

    @Override
    @Transactional
    public InviteVO create(long userId) {
        RoomContext.requireAdmin();
        long roomId = RoomContext.roomId();
        Instant now = clock.instant();
        inviteMapper.revokeAll(roomId);
        for (int attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
            RoomInvite invite = RoomInvite.builder()
                    .roomId(roomId)
                    .code(newCode())
                    .expiresAt(now.plus(VALIDITY))
                    .revoked(false)
                    .createdBy(userId)
                    .createdAt(now)
                    .build();
            try {
                inviteMapper.insert(invite);
                return new InviteVO(invite.getCode(), invite.getExpiresAt());
            } catch (DuplicateKeyException collision) {
                // Another invite already uses this code: draw again.
            }
        }
        throw new AppException(ErrorCode.INTERNAL);
    }

    @Override
    public InviteVO current() {
        RoomContext.requireAdmin();
        RoomInvite invite = inviteMapper.findCurrent(RoomContext.roomId(), clock.instant());
        return invite == null ? null : new InviteVO(invite.getCode(), invite.getExpiresAt());
    }

    @Override
    public InvitePreviewVO preview(String code) {
        RoomInvite invite = requireValid(code);
        Room room = roomMapper.findById(invite.getRoomId());
        if (room == null) {
            throw invalid();
        }
        return new InvitePreviewVO(room.getId(), room.getApartment(), room.getBuilding(), room.getRoomNo(),
                memberMapper.findAdminName(room.getId()), memberMapper.countActive(room.getId()));
    }

    @Override
    @Transactional
    public JoinResultVO join(String code, Long callerId, JoinDTO dto) {
        RoomInvite invite = requireValid(code);
        long roomId = invite.getRoomId();
        User user;
        if (callerId != null) {
            user = userMapper.findById(callerId);
            if (user == null) {
                throw new AppException(ErrorCode.UNAUTHORIZED);
            }
        } else {
            user = register(dto);
        }
        if (memberMapper.findActive(roomId, user.getId()) != null) {
            throw new AppException(ErrorCode.ALREADY_MEMBER);
        }
        Instant now = clock.instant();
        if (memberMapper.reactivate(roomId, user.getId(), now) == 0) {
            memberMapper.insert(RoomMember.builder().roomId(roomId).userId(user.getId()).role(Role.MEMBER)
                    .status(MemberStatus.ACTIVE).joinedAt(now).build());
        }
        return new JoinResultVO(jwtService.issue(user.getId(), user.getTokenVersion()),
                new UserVO(user.getId(), user.getName(), user.getAccount(), user.isMustChangePassword()), roomId);
    }

    private User register(JoinDTO dto) {
        String name = dto == null || dto.name() == null ? "" : dto.name().trim();
        String account = dto == null || dto.account() == null ? "" : dto.account().trim();
        String password = dto == null || dto.password() == null ? "" : dto.password();
        if (name.isEmpty() || name.length() > 20) {
            throw validation("name must be 1-20 characters.");
        }
        if (!ACCOUNT.matcher(account).matches()) {
            throw validation("account must be 3-32 letters or digits.");
        }
        if (!PasswordPolicy.lengthOk(password)) {
            throw validation("password must be 8-64 characters.");
        }
        if (PasswordPolicy.tooManyBytes(password)) {
            throw validation("password must be at most 72 bytes.");
        }
        if (userMapper.findByAccount(account) != null) {
            throw new AppException(ErrorCode.ACCOUNT_TAKEN);
        }
        User user = User.builder().name(name).account(account).passwordHash(passwordEncoder.encode(password))
                .createdAt(clock.instant()).build();
        try {
            userMapper.insert(user);
        } catch (DuplicateKeyException race) {
            throw new AppException(ErrorCode.ACCOUNT_TAKEN);
        }
        return user;
    }

    private RoomInvite requireValid(String code) {
        RoomInvite invite = inviteMapper.findByCode(code == null ? "" : code.trim().toUpperCase());
        if (invite == null || invite.isRevoked() || !invite.getExpiresAt().isAfter(clock.instant())) {
            throw invalid();
        }
        return invite;
    }

    private String newCode() {
        StringBuilder sb = new StringBuilder(CODE_LENGTH);
        for (int i = 0; i < CODE_LENGTH; i++) {
            sb.append(ALPHABET.charAt(random.nextInt(ALPHABET.length())));
        }
        return sb.toString();
    }

    private static AppException invalid() {
        return new AppException(ErrorCode.INVITE_INVALID, INVITE_INVALID_MESSAGE);
    }

    private static AppException validation(String message) {
        return new AppException(ErrorCode.VALIDATION, message);
    }
}
