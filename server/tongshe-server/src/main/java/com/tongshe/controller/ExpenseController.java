package com.tongshe.controller;

import com.tongshe.common.result.Result;
import com.tongshe.pojo.dto.ConfirmDTO;
import com.tongshe.pojo.dto.DisputeDTO;
import com.tongshe.pojo.dto.ExpenseUpdateDTO;
import com.tongshe.pojo.dto.ExpenseUpsertDTO;
import com.tongshe.pojo.dto.RecordPaymentDTO;
import com.tongshe.pojo.dto.VoidDTO;
import com.tongshe.pojo.vo.ExpenseDetailVO;
import com.tongshe.pojo.vo.PaymentVO;
import com.tongshe.service.PaymentService;
import com.tongshe.service.ExpenseService;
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
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/rooms/{roomId}/expenses")
public class ExpenseController {

    private final ExpenseService expenseService;
    private final PaymentService paymentService;
    private final IdempotencyService idempotency;

    public ExpenseController(ExpenseService expenseService, PaymentService paymentService,
                             IdempotencyService idempotency) {
        this.expenseService = expenseService;
        this.paymentService = paymentService;
        this.idempotency = idempotency;
    }

    @PostMapping
    public Result<ExpenseDetailVO> create(@PathVariable long roomId, @RequestBody ExpenseUpsertDTO dto,
                                          HttpServletRequest request) {
        String key = IdempotencyKey.require(request);
        // Not in a transaction here: run() owns it, and the service's @Transactional joins it (R-8).
        return Result.success(idempotency.run(CurrentUser.id(), key, IdemRequest.of("expense.create", dto, roomId),
                ExpenseDetailVO.class, () -> expenseService.create(dto)));
    }

    @PutMapping("/{id}")
    public Result<ExpenseDetailVO> update(@PathVariable long roomId, @PathVariable long id,
                                          @RequestBody ExpenseUpdateDTO dto) {
        return Result.success(expenseService.update(id, dto));
    }

    @PostMapping("/{id}/void")
    public Result<ExpenseDetailVO> voidExpense(@PathVariable long roomId, @PathVariable long id,
                                               @RequestBody VoidDTO dto) {
        return Result.success(expenseService.voidExpense(id, dto.reason()));
    }

    @PostMapping("/{id}/confirm")
    public Result<ExpenseDetailVO> confirm(@PathVariable long roomId, @PathVariable long id,
                                           @RequestBody ConfirmDTO dto) {
        return Result.success(expenseService.confirm(id, dto.version()));
    }

    @PostMapping("/{id}/dispute")
    public Result<ExpenseDetailVO> dispute(@PathVariable long roomId, @PathVariable long id,
                                           @RequestBody DisputeDTO dto) {
        return Result.success(expenseService.dispute(id, dto.version(), dto.reason()));
    }

    @PostMapping("/{id}/payments")
    public Result<PaymentVO> recordPayment(@PathVariable long roomId, @PathVariable long id,
                                           @RequestBody RecordPaymentDTO dto, HttpServletRequest request) {
        String key = IdempotencyKey.require(request);
        return Result.success(idempotency.run(CurrentUser.id(), key,
                IdemRequest.of("payment.record", dto, roomId, id), PaymentVO.class,
                () -> paymentService.record(id, dto)));
    }

    @GetMapping("/{id}")
    public Result<ExpenseDetailVO> get(@PathVariable long roomId, @PathVariable long id) {
        return Result.success(expenseService.detail(id));
    }
}
