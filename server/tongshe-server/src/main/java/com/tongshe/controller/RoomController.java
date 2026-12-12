package com.tongshe.controller;

import com.tongshe.common.result.Result;
import com.tongshe.pojo.vo.InviteVO;
import com.tongshe.pojo.vo.RoomVO;
import com.tongshe.service.InviteService;
import com.tongshe.service.RoomService;
import com.tongshe.web.CurrentUser;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/rooms/{roomId}")
public class RoomController {

    private final RoomService roomService;
    private final InviteService inviteService;

    public RoomController(RoomService roomService, InviteService inviteService) {
        this.roomService = roomService;
        this.inviteService = inviteService;
    }

    @GetMapping
    public Result<RoomVO> get(@PathVariable long roomId) {
        return Result.success(roomService.view());
    }

    @PostMapping("/invites")
    public Result<InviteVO> createInvite(@PathVariable long roomId) {
        return Result.success(inviteService.create(CurrentUser.id()));
    }

    @GetMapping("/invites/current")
    public Result<InviteVO> currentInvite(@PathVariable long roomId) {
        return Result.success(inviteService.current());
    }
}
