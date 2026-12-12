package com.tongshe.service.impl;

import com.tongshe.pojo.entity.Expense;
import com.tongshe.pojo.entity.ExpenseShare;
import com.tongshe.pojo.entity.Payment;
import com.tongshe.pojo.enums.ConfirmStatus;
import com.tongshe.pojo.enums.ExpenseStatus;
import com.tongshe.pojo.enums.PaymentStatus;
import com.tongshe.pojo.enums.SharePaymentStatus;
import com.tongshe.pojo.vo.PermissionsVO;

import java.util.List;

/**
 * R17: the single source of truth for who may do what to an expense. Pure functions, no Spring and no database.
 * The detail view calls {@link #of}; services enforce the same small predicates before they act, so what the
 * client is offered and what the server accepts cannot drift apart.
 *
 * <p>{@code payments} are the payments of the expense that may still matter (at least the live ones). Payments of
 * superseded share versions are cancelled or rejected before a re-split, so no share filtering is needed here.
 */
public final class ExpensePermissions {

    private ExpensePermissions() {
    }

    public static PermissionsVO of(Expense expense, List<ExpenseShare> shares, List<Payment> payments, long userId) {
        ExpenseShare mine = shareOf(shares, userId);
        boolean canEdit = canEdit(expense, userId);
        return new PermissionsVO(
                canConfirm(expense, mine),
                canDispute(expense, mine),
                canPay(expense, mine, userId),
                canEdit,
                canEdit && !hasLivePayment(payments),
                canVoid(expense, userId),
                payments.stream()
                        .filter(p -> canVerify(expense, p, userId))
                        .map(Payment::getId)
                        .toList());
    }

    /** The user's share among the current shares, or null. */
    public static ExpenseShare shareOf(List<ExpenseShare> shares, long userId) {
        return shares.stream().filter(s -> s.getUserId() == userId).findFirst().orElse(null);
    }

    public static boolean isActive(Expense expense) {
        return expense.getStatus() == ExpenseStatus.ACTIVE;
    }

    /** My share is PENDING or DISPUTED. */
    public static boolean canConfirm(Expense expense, ExpenseShare mine) {
        return isActive(expense) && mine != null
                && (mine.getConfirmStatus() == ConfirmStatus.PENDING || mine.getConfirmStatus() == ConfirmStatus.DISPUTED);
    }

    /** My share is PENDING. */
    public static boolean canDispute(Expense expense, ExpenseShare mine) {
        return isActive(expense) && mine != null && mine.getConfirmStatus() == ConfirmStatus.PENDING;
    }

    /** My share is CONFIRMED and UNPAID, and I am not the payer. */
    public static boolean canPay(Expense expense, ExpenseShare mine, long userId) {
        return isActive(expense) && mine != null
                && mine.getUserId() == userId
                && expense.getPayerId() != userId
                && mine.getConfirmStatus() == ConfirmStatus.CONFIRMED
                && mine.getPaymentStatus() == SharePaymentStatus.UNPAID;
    }

    public static boolean canEdit(Expense expense, long userId) {
        return isActive(expense) && expense.getCreatedBy() == userId;
    }

    public static boolean canVoid(Expense expense, long userId) {
        return canEdit(expense, userId);
    }

    /** Only the payee may verify, and only a PENDING_VERIFY payment of an ACTIVE expense. */
    public static boolean canVerify(Expense expense, Payment payment, long userId) {
        return isActive(expense) && payment.getStatus() == PaymentStatus.PENDING_VERIFY
                && payment.getPayeeUserId() == userId;
    }

    /** PENDING_VERIFY or VERIFIED: such a payment locks amounts, participants, split method and payer (R6). */
    public static boolean isLive(Payment payment) {
        return payment.getStatus() == PaymentStatus.PENDING_VERIFY || payment.getStatus() == PaymentStatus.VERIFIED;
    }

    public static boolean hasLivePayment(List<Payment> payments) {
        return payments.stream().anyMatch(ExpensePermissions::isLive);
    }
}
