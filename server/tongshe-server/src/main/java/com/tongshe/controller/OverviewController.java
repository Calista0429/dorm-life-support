package com.tongshe.controller;

import com.tongshe.common.result.Result;
import com.tongshe.pojo.vo.OverviewVO;
import com.tongshe.service.LedgerService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/rooms/{roomId}/overview")
public class OverviewController {

    private final LedgerService ledgerService;

    public OverviewController(LedgerService ledgerService) {
        this.ledgerService = ledgerService;
    }

    @GetMapping
    public Result<OverviewVO> overview(@PathVariable long roomId) {
        return Result.success(ledgerService.overview());
    }
}
