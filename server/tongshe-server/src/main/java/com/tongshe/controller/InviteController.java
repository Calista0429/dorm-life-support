package com.tongshe.controller;

import com.tongshe.common.result.Result;
import com.tongshe.pojo.dto.JoinDTO;
import com.tongshe.pojo.vo.JoinResultVO;
import com.tongshe.pojo.vo.InvitePreviewVO;
import com.tongshe.service.InviteService;
import com.tongshe.web.CurrentUser;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/invites")
public class InviteController {

    private final InviteService inviteService;

    public InviteController(InviteService inviteService) {
        this.inviteService = inviteService;
    }

    @GetMapping("/{code}")
    public Result<InvitePreviewVO> preview(@PathVariable String code) {
        return Result.success(inviteService.preview(code));
    }

    @PostMapping("/{code}/join")
    public Result<JoinResultVO> join(@PathVariable String code, @RequestBody(required = false) JoinDTO dto) {
        return Result.success(inviteService.join(code, CurrentUser.idOrNull(), dto));
    }
}
