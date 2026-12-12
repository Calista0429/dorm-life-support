package com.tongshe.controller;

import com.tongshe.common.result.Result;
import com.tongshe.pojo.vo.AttachmentLinkVO;
import com.tongshe.pojo.vo.AttachmentVO;
import com.tongshe.service.AttachmentService;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/rooms/{roomId}/attachments")
public class AttachmentController {

    private final AttachmentService attachmentService;

    public AttachmentController(AttachmentService attachmentService) {
        this.attachmentService = attachmentService;
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Result<AttachmentVO> upload(@PathVariable long roomId,
                                       @RequestParam(value = "file", required = false) MultipartFile file) {
        return Result.success(attachmentService.upload(file));
    }

    @GetMapping("/{id}")
    public Result<AttachmentLinkVO> get(@PathVariable long roomId, @PathVariable long id) {
        return Result.success(attachmentService.view(id));
    }
}
