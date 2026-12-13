package com.tongshe.controller;

import com.tongshe.common.result.Result;
import com.tongshe.pojo.vo.BlockerVO;
import com.tongshe.pojo.vo.RoomVO;
import com.tongshe.pojo.vo.TemporaryPasswordVO;
import com.tongshe.service.MemberService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/rooms/{roomId}")
public class MemberController {

    private final MemberService memberService;

    public MemberController(MemberService memberService) {
        this.memberService = memberService;
    }

    @GetMapping("/members/{userId}/blockers")
    public Result<List<BlockerVO>> blockers(@PathVariable long roomId, @PathVariable long userId) {
        return Result.success(memberService.blockers(userId));
    }

    @PostMapping("/leave")
    public Result<Void> leave(@PathVariable long roomId) {
        memberService.leave();
        return Result.success();
    }

    @PostMapping("/members/{userId}/remove")
    public Result<RoomVO> remove(@PathVariable long roomId, @PathVariable long userId) {
        return Result.success(memberService.remove(userId));
    }

    @PostMapping("/members/{userId}/make-admin")
    public Result<RoomVO> makeAdmin(@PathVariable long roomId, @PathVariable long userId) {
        return Result.success(memberService.makeAdmin(userId));
    }

    @PostMapping("/members/{userId}/reset-password")
    public Result<TemporaryPasswordVO> resetPassword(@PathVariable long roomId, @PathVariable long userId) {
        return Result.success(memberService.resetPassword(userId));
    }
}
