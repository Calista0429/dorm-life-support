package com.tongshe.service;

import com.tongshe.pojo.dto.LoginDTO;
import com.tongshe.pojo.vo.AuthResult;
import com.tongshe.pojo.vo.MeVO;

public interface AuthService {
    AuthResult login(LoginDTO dto);

    MeVO me(long userId);
}
