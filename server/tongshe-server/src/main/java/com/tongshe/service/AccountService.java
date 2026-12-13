package com.tongshe.service;

import com.tongshe.pojo.dto.PasswordChangeDTO;
import com.tongshe.pojo.vo.AuthResult;

public interface AccountService {

    /** Replaces the caller's password and returns a token for the new token version. */
    AuthResult changePassword(long userId, PasswordChangeDTO dto);
}
