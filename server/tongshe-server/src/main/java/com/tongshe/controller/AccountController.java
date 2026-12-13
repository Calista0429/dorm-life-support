package com.tongshe.controller;

import com.tongshe.common.result.Result;
import com.tongshe.pojo.dto.PasswordChangeDTO;
import com.tongshe.pojo.vo.AuthResult;
import com.tongshe.service.AccountService;
import com.tongshe.web.CurrentUser;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/me")
public class AccountController {

    private final AccountService accountService;

    public AccountController(AccountService accountService) {
        this.accountService = accountService;
    }

    @PutMapping("/password")
    public Result<AuthResult> changePassword(@RequestBody PasswordChangeDTO dto) {
        return Result.success(accountService.changePassword(CurrentUser.id(), dto));
    }
}
