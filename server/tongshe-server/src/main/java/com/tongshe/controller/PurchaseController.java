package com.tongshe.controller;

import com.tongshe.common.result.PageResult;
import com.tongshe.common.result.Result;
import com.tongshe.pojo.vo.PurchaseCardVO;
import com.tongshe.service.PurchaseService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/rooms/{roomId}/purchases")
public class PurchaseController {

    private final PurchaseService purchaseService;

    public PurchaseController(PurchaseService purchaseService) {
        this.purchaseService = purchaseService;
    }

    @GetMapping
    public Result<PageResult<PurchaseCardVO>> list(@PathVariable long roomId,
                                                   @RequestParam(required = false) Integer page,
                                                   @RequestParam(required = false) Integer pageSize) {
        return Result.success(purchaseService.list(page, pageSize));
    }
}
