package com.tongshe.controller;

import com.tongshe.common.result.Result;
import com.tongshe.pojo.dto.RejectDTO;
import com.tongshe.pojo.vo.ExpenseDetailVO;
import com.tongshe.service.PaymentService;
import com.tongshe.service.impl.IdemRequest;
import com.tongshe.service.impl.IdempotencyService;
import com.tongshe.web.CurrentUser;
import com.tongshe.web.IdempotencyKey;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/rooms/{roomId}/payments/{paymentId}")
public class PaymentController {

    private final PaymentService paymentService;
    private final IdempotencyService idempotency;

    public PaymentController(PaymentService paymentService, IdempotencyService idempotency) {
        this.paymentService = paymentService;
        this.idempotency = idempotency;
    }

    @PostMapping("/verify")
    public Result<ExpenseDetailVO> verify(@PathVariable long roomId, @PathVariable long paymentId,
                                          HttpServletRequest request) {
        String key = IdempotencyKey.require(request);
        // Outside any transaction: run() owns it (R-8).
        return Result.success(idempotency.run(CurrentUser.id(), key,
                IdemRequest.of("payment.verify", null, roomId, paymentId), ExpenseDetailVO.class,
                () -> paymentService.verify(paymentId)));
    }

    @PostMapping("/reject")
    public Result<ExpenseDetailVO> reject(@PathVariable long roomId, @PathVariable long paymentId,
                                          @RequestBody RejectDTO dto) {
        return Result.success(paymentService.reject(paymentId, dto.reason()));
    }
}
