package com.tongshe.service.impl;

import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import com.tongshe.mapper.UserMapper;
import com.tongshe.pojo.dto.PasswordChangeDTO;
import com.tongshe.pojo.entity.User;
import com.tongshe.pojo.vo.AuthResult;
import com.tongshe.pojo.vo.UserVO;
import com.tongshe.service.AccountService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class AccountServiceImpl implements AccountService {

    private final UserMapper userMapper;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AccountServiceImpl(UserMapper userMapper, PasswordEncoder passwordEncoder, JwtService jwtService) {
        this.userMapper = userMapper;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    @Override
    public AuthResult changePassword(long userId, PasswordChangeDTO dto) {
        User user = userMapper.findById(userId);
        if (user == null) {
            throw new AppException(ErrorCode.UNAUTHORIZED);
        }
        String newPassword = dto == null || dto.newPassword() == null ? "" : dto.newPassword();
        if (!PasswordPolicy.lengthOk(newPassword)) {
            throw validation("password must be 8-64 characters.");
        }
        if (PasswordPolicy.tooManyBytes(newPassword)) {
            throw validation("password must be at most 72 bytes.");
        }
        if (user.isMustChangePassword()) {
            if (passwordEncoder.matches(newPassword, user.getPasswordHash())) {
                throw validation("Choose a password different from the temporary one.");
            }
        } else {
            String current = dto.currentPassword();
            // VALIDATION, never LOGIN_FAILED: the web client signs the user out on 401.
            if (current == null || !passwordEncoder.matches(current, user.getPasswordHash())) {
                throw validation("Current password is incorrect.");
            }
        }
        userMapper.updatePassword(userId, passwordEncoder.encode(newPassword), false);
        User updated = userMapper.findById(userId);
        return new AuthResult(jwtService.issue(userId, updated.getTokenVersion()),
                new UserVO(updated.getId(), updated.getName(), updated.getAccount(), updated.isMustChangePassword()));
    }

    private static AppException validation(String message) {
        return new AppException(ErrorCode.VALIDATION, message);
    }
}
