package com.tongshe.controller;

import com.tongshe.common.result.PageResult;
import com.tongshe.common.result.Result;
import com.tongshe.pojo.dto.RepairAssigneeDTO;
import com.tongshe.pojo.dto.RepairCreateDTO;
import com.tongshe.pojo.dto.RepairNoteDTO;
import com.tongshe.pojo.dto.RepairPhotoDTO;
import com.tongshe.pojo.dto.RepairStatusDTO;
import com.tongshe.pojo.vo.RepairBoardVO;
import com.tongshe.pojo.vo.RepairCardVO;
import com.tongshe.pojo.vo.RepairDetailVO;
import com.tongshe.service.RepairService;
import com.tongshe.service.impl.IdemRequest;
import com.tongshe.service.impl.IdempotencyService;
import com.tongshe.web.CurrentUser;
import com.tongshe.web.IdempotencyKey;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/rooms/{roomId}/repairs")
public class RepairController {

    private final RepairService repairService;
    private final IdempotencyService idempotency;

    public RepairController(RepairService repairService, IdempotencyService idempotency) {
        this.repairService = repairService;
        this.idempotency = idempotency;
    }

    @GetMapping
    public Result<RepairBoardVO> board(@PathVariable long roomId) {
        return Result.success(repairService.board());
    }

    /** A literal path, so it wins over {@code /{id}}. */
    @GetMapping("/closed")
    public Result<PageResult<RepairCardVO>> closed(@PathVariable long roomId,
                                                   @RequestParam(required = false) Integer page,
                                                   @RequestParam(required = false) Integer pageSize) {
        return Result.success(repairService.closed(page, pageSize));
    }

    @PostMapping
    public Result<RepairDetailVO> create(@PathVariable long roomId, @RequestBody RepairCreateDTO dto,
                                         HttpServletRequest request) {
        String key = IdempotencyKey.require(request);
        return Result.success(idempotency.run(CurrentUser.id(), key, IdemRequest.of("repair.create", dto, roomId),
                RepairDetailVO.class, () -> repairService.create(dto)));
    }

    @GetMapping("/{id}")
    public Result<RepairDetailVO> get(@PathVariable long roomId, @PathVariable long id) {
        return Result.success(repairService.detail(id));
    }

    @PostMapping("/{id}/status")
    public Result<RepairDetailVO> status(@PathVariable long roomId, @PathVariable long id,
                                         @RequestBody RepairStatusDTO dto) {
        return Result.success(repairService.changeStatus(id, dto));
    }

    @PostMapping("/{id}/notes")
    public Result<RepairDetailVO> note(@PathVariable long roomId, @PathVariable long id,
                                       @RequestBody RepairNoteDTO dto, HttpServletRequest request) {
        String key = IdempotencyKey.require(request);
        return Result.success(idempotency.run(CurrentUser.id(), key, IdemRequest.of("repair.note", dto, roomId, id),
                RepairDetailVO.class, () -> repairService.addNote(id, dto.note())));
    }

    @PutMapping("/{id}/assignee")
    public Result<RepairDetailVO> assignee(@PathVariable long roomId, @PathVariable long id,
                                           @RequestBody RepairAssigneeDTO dto) {
        return Result.success(repairService.setAssignee(id, dto));
    }

    @PostMapping("/{id}/photos")
    public Result<RepairDetailVO> photo(@PathVariable long roomId, @PathVariable long id,
                                        @RequestBody RepairPhotoDTO dto) {
        return Result.success(repairService.addPhoto(id, dto.attachmentId()));
    }
}
