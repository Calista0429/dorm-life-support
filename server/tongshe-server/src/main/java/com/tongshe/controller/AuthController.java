package com.tongshe.controller;

import com.tongshe.common.result.Result;
import com.tongshe.pojo.dto.LoginDTO;
import com.tongshe.pojo.vo.AuthResult;
import com.tongshe.pojo.vo.MeVO;
import com.tongshe.service.AuthService;
import com.tongshe.web.CurrentUser;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/auth/login")
    public Result<AuthResult> login(@Valid @RequestBody LoginDTO dto) {
        return Result.success(authService.login(dto));
    }

    @GetMapping("/me")
    public Result<MeVO> me() {
        return Result.success(authService.me(CurrentUser.id()));
    }
}
