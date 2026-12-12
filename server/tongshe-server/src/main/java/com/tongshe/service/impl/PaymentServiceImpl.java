package com.tongshe.service.impl;

import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import com.tongshe.mapper.ExpenseMapper;
import com.tongshe.mapper.ExpenseShareMapper;
import com.tongshe.mapper.PaymentMapper;
import com.tongshe.mapper.UserMapper;
import com.tongshe.pojo.dto.RecordPaymentDTO;
import com.tongshe.pojo.entity.Expense;
import com.tongshe.pojo.entity.ExpenseShare;
import com.tongshe.pojo.entity.Payment;
import com.tongshe.pojo.enums.EventType;
import com.tongshe.pojo.enums.PaymentStatus;
import com.tongshe.pojo.enums.SharePaymentStatus;
import com.tongshe.pojo.vo.ExpenseDetailVO;
import com.tongshe.pojo.vo.PaymentVO;
import com.tongshe.service.AttachmentService;
import com.tongshe.service.ExpenseService;
import com.tongshe.service.PaymentService;
import com.tongshe.web.CurrentUser;
import com.tongshe.web.RoomContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;

@Service
public class PaymentServiceImpl implements PaymentService {

    private static final int MAX_REASON = 200;
    /** How far into the future a client's "paid at" may be, to forgive a skewed device clock. */
    private static final Duration CLOCK_SKEW = Duration.ofMinutes(5);

    private final ExpenseMapper expenseMapper;
    private final ExpenseShareMapper shareMapper;
    private final PaymentMapper paymentMapper;
    private final UserMapper userMapper;
    private final AttachmentService attachmentService;
    private final ExpenseService expenseService;
    private final ExpenseEventRecorder events;
    private final Clock clock;

    public PaymentServiceImpl(ExpenseMapper expenseMapper, ExpenseShareMapper shareMapper, PaymentMapper paymentMapper,
                              UserMapper userMapper, AttachmentService attachmentService,
                              ExpenseService expenseService, ExpenseEventRecorder events, Clock clock) {
        this.expenseMapper = expenseMapper;
        this.shareMapper = shareMapper;
        this.paymentMapper = paymentMapper;
        this.userMapper = userMapper;
        this.attachmentService = attachmentService;
        this.expenseService = expenseService;
        this.events = events;
        this.clock = clock;
    }

    @Override
    @Transactional
    public PaymentVO record(long expenseId, RecordPaymentDTO dto) {
        validate(dto);
        long userId = CurrentUser.id();
        long roomId = RoomContext.roomId();

        Expense expense = expenseMapper.lockInRoom(expenseId, roomId);
        if (expense == null) {
            throw new AppException(ErrorCode.NOT_FOUND);
        }
        if (!ExpensePermissions.isActive(expense)) {
            throw new AppException(ErrorCode.INVALID_STATE, "This expense has been voided");
        }
        if (dto.version().intValue() != expense.getVersion()) {
            throw new AppException(ErrorCode.VERSION_CONFLICT,
                    "This expense was updated. Review the new amounts before paying.");
        }
        ExpenseShare mine = ExpensePermissions.shareOf(shareMapper.findByVersion(expenseId, expense.getVersion()), userId);
        if (mine == null) {
            throw new AppException(ErrorCode.FORBIDDEN_ACTION, "You are not part of this expense");
        }
        if (expense.getPayerId() == userId) {
            throw new AppException(ErrorCode.FORBIDDEN_ACTION, "You paid this expense, so you have nothing to pay");
        }
        if (!ExpensePermissions.canPay(expense, mine, userId)) {
            throw new AppException(ErrorCode.INVALID_STATE,
                    "Only a confirmed, unpaid share can be paid");
        }
        if (dto.attachmentId() != null) {
            attachmentService.requireInRoom(dto.attachmentId(), roomId);
        }

        Payment payment = Payment.builder()
                .roomId(roomId).expenseId(expenseId).shareId(mine.getId())
                .payerUserId(userId).payeeUserId(expense.getPayerId())
                .amount(mine.getAmount()).paidAt(dto.paidAt()).method(dto.method())
                .attachmentId(dto.attachmentId()).status(PaymentStatus.PENDING_VERIFY)
                .createdAt(clock.instant())
                .build();
        paymentMapper.insert(payment);
        // The conditional update is the real guard against a second submission; 0 rows rolls the insert back.
        if (shareMapper.transition(mine.getId(), SharePaymentStatus.UNPAID, SharePaymentStatus.PENDING_VERIFY) != 1) {
            throw new AppException(ErrorCode.INVALID_STATE, "This share has already been paid");
        }
        events.record(expenseId, EventType.PAYMENT_SUBMITTED,
                Map.of("paymentId", payment.getId(), "amount", mine.getAmount().toPlainString()));
        return new PaymentVO(payment.getId(), mine.getAmount(), userMapper.findById(expense.getPayerId()).getName(),
                payment.getPaidAt(), payment.getMethod(), payment.getStatus(),
                payment.getAttachmentId());
    }

    @Override
    @Transactional
    public ExpenseDetailVO verify(long paymentId) {
        Payment payment = lockPayment(paymentId);
        Instant now = clock.instant();
        if (paymentMapper.markVerified(paymentId, now) != 1
                || shareMapper.transition(payment.getShareId(), SharePaymentStatus.PENDING_VERIFY,
                SharePaymentStatus.SETTLED) != 1) {
            throw new AppException(ErrorCode.INVALID_STATE, "This payment can no longer be verified");
        }
        events.record(payment.getExpenseId(), EventType.PAYMENT_VERIFIED,
                Map.of("paymentId", paymentId, "amount", payment.getAmount().toPlainString()));
        return expenseService.detail(payment.getExpenseId());
    }

    @Override
    @Transactional
    public ExpenseDetailVO reject(long paymentId, String reason) {
        String text = reason == null ? "" : reason.strip();
        if (text.isEmpty() || text.length() > MAX_REASON) {
            throw new AppException(ErrorCode.VALIDATION, "Reason must be 1 to " + MAX_REASON + " characters");
        }
        Payment payment = lockPayment(paymentId);
        if (paymentMapper.markRejected(paymentId, text) != 1
                || shareMapper.transition(payment.getShareId(), SharePaymentStatus.PENDING_VERIFY,
                SharePaymentStatus.UNPAID) != 1) {
            throw new AppException(ErrorCode.INVALID_STATE, "This payment can no longer be rejected");
        }
        events.record(payment.getExpenseId(), EventType.PAYMENT_REJECTED, Map.of("paymentId", paymentId, "reason", text));
        return expenseService.detail(payment.getExpenseId());
    }

    /**
     * R-13 lock order for verify and reject: find the payment in this room (404), lock its expense, then re-read the
     * payment, because another request may have changed it while we waited. Only the payee may act (403), and only on
     * a PENDING_VERIFY payment of an active expense (409).
     */
    private Payment lockPayment(long paymentId) {
        long roomId = RoomContext.roomId();
        Payment found = paymentMapper.findInRoom(paymentId, roomId);
        if (found == null) {
            throw new AppException(ErrorCode.NOT_FOUND);
        }
        Expense expense = expenseMapper.lockInRoom(found.getExpenseId(), roomId);
        if (expense == null) {
            throw new AppException(ErrorCode.NOT_FOUND);
        }
        Payment payment = paymentMapper.findInRoom(paymentId, roomId);
        if (payment == null) {
            throw new AppException(ErrorCode.NOT_FOUND);
        }
        if (payment.getPayeeUserId() != CurrentUser.id()) {
            throw new AppException(ErrorCode.FORBIDDEN_ACTION, "Only the person who was paid can do this");
        }
        if (!ExpensePermissions.canVerify(expense, payment, CurrentUser.id())) {
            throw new AppException(ErrorCode.INVALID_STATE, "This payment is no longer waiting for verification");
        }
        return payment;
    }

    private void validate(RecordPaymentDTO dto) {
        if (dto == null || dto.version() == null) {
            throw new AppException(ErrorCode.VALIDATION, "version is required");
        }
        if (!Boolean.TRUE.equals(dto.acknowledged())) {
            throw new AppException(ErrorCode.VALIDATION, "Confirm that you have paid outside the app");
        }
        if (dto.method() == null) {
            throw new AppException(ErrorCode.VALIDATION, "Choose how you paid");
        }
        if (dto.paidAt() == null) {
            throw new AppException(ErrorCode.VALIDATION, "paidAt is required");
        }
        if (dto.paidAt().isAfter(clock.instant().plus(CLOCK_SKEW))) {
            throw new AppException(ErrorCode.VALIDATION, "Payment time cannot be in the future");
        }
    }
}
