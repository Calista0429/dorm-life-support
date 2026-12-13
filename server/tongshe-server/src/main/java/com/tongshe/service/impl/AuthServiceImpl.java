package com.tongshe.service.impl;

import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import com.tongshe.mapper.RoomMemberMapper;
import com.tongshe.mapper.UserMapper;
import com.tongshe.pojo.dto.LoginDTO;
import com.tongshe.pojo.entity.User;
import com.tongshe.pojo.vo.AuthResult;
import com.tongshe.pojo.vo.MeVO;
import com.tongshe.pojo.vo.UserVO;
import com.tongshe.service.AuthService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class AuthServiceImpl implements AuthService {

    /** Same text for an unknown account and a wrong password, so the response does not reveal which accounts exist. */
    private static final String LOGIN_FAILED_MESSAGE = "Account or password is incorrect.";

    /** A valid BCrypt hash checked when the account is unknown, so both failures take about as long. */
    private final String dummyHash;

    private final UserMapper userMapper;
    private final RoomMemberMapper roomMemberMapper;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AuthServiceImpl(UserMapper userMapper, RoomMemberMapper roomMemberMapper,
                           PasswordEncoder passwordEncoder, JwtService jwtService) {
        this.userMapper = userMapper;
        this.roomMemberMapper = roomMemberMapper;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.dummyHash = passwordEncoder.encode("tongshe-dummy-password");
    }

    @Override
    public AuthResult login(LoginDTO dto) {
        User user = userMapper.findByAccount(dto.account());
        boolean ok = passwordEncoder.matches(dto.password(), user != null ? user.getPasswordHash() : dummyHash);
        if (user == null || !ok) {
            throw new AppException(ErrorCode.LOGIN_FAILED, LOGIN_FAILED_MESSAGE);
        }
        return new AuthResult(jwtService.issue(user.getId(), user.getTokenVersion()), toVO(user));
    }

    @Override
    public MeVO me(long userId) {
        User user = userMapper.findById(userId);
        if (user == null) {
            throw new AppException(ErrorCode.UNAUTHORIZED);
        }
        return new MeVO(user.getId(), user.getName(), user.getAccount(), user.isMustChangePassword(), roomMemberMapper.findRoomsOfUser(userId));
    }

    private static UserVO toVO(User user) {
        return new UserVO(user.getId(), user.getName(), user.getAccount(), user.isMustChangePassword());
    }
}
