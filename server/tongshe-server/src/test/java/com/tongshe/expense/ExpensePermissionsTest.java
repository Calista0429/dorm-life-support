package com.tongshe.expense;

import com.tongshe.pojo.entity.Expense;
import com.tongshe.pojo.entity.ExpenseShare;
import com.tongshe.pojo.entity.Payment;
import com.tongshe.pojo.enums.ConfirmStatus;
import com.tongshe.pojo.enums.ExpenseStatus;
import com.tongshe.pojo.enums.PaymentStatus;
import com.tongshe.pojo.enums.SharePaymentStatus;
import com.tongshe.pojo.vo.PermissionsVO;
import com.tongshe.service.impl.ExpensePermissions;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class ExpensePermissionsTest {

    static final long CREATOR = 1;
    static final long PAYER = 1;
    static final long ZHOU = 2;
    static final long CHEN = 3;

    static Expense expense(ExpenseStatus status) {
        return Expense.builder().id(10L).roomId(1L).payerId(PAYER).createdBy(CREATOR).version(1).status(status).build();
    }

    static ExpenseShare share(long id, long userId, ConfirmStatus confirm, SharePaymentStatus pay) {
        return ExpenseShare.builder().id(id).expenseId(10L).expenseVersion(1).userId(userId)
                .amount(new BigDecimal("33.33")).confirmStatus(confirm).paymentStatus(pay).build();
    }

    static Payment payment(long id, long shareId, long payee, PaymentStatus status) {
        return Payment.builder().id(id).expenseId(10L).shareId(shareId).payeeUserId(payee).status(status)
                .amount(new BigDecimal("33.33")).build();
    }

    static final List<ExpenseShare> SHARES = List.of(
            share(1, PAYER, ConfirmStatus.CONFIRMED, SharePaymentStatus.ADVANCED),
            share(2, ZHOU, ConfirmStatus.PENDING, SharePaymentStatus.UNPAID),
            share(3, CHEN, ConfirmStatus.CONFIRMED, SharePaymentStatus.UNPAID));

    @Test
    void pendingShareOwner_canConfirmAndDispute_cannotPay() {
        PermissionsVO p = ExpensePermissions.of(expense(ExpenseStatus.ACTIVE), SHARES, List.of(), ZHOU);
        assertThat(p.canConfirm()).isTrue();
        assertThat(p.canDispute()).isTrue();
        assertThat(p.canPay()).isFalse();
    }

    @Test
    void disputedShareOwner_canConfirmButNotDisputeAgain() {
        List<ExpenseShare> shares = List.of(share(2, ZHOU, ConfirmStatus.DISPUTED, SharePaymentStatus.UNPAID));
        PermissionsVO p = ExpensePermissions.of(expense(ExpenseStatus.ACTIVE), shares, List.of(), ZHOU);
        assertThat(p.canConfirm()).isTrue();
        assertThat(p.canDispute()).isFalse();
    }

    @Test
    void confirmedUnpaidNonPayer_canPay() {
        PermissionsVO p = ExpensePermissions.of(expense(ExpenseStatus.ACTIVE), SHARES, List.of(), CHEN);
        assertThat(p.canPay()).isTrue();
        assertThat(p.canConfirm()).isFalse();
        assertThat(p.canDispute()).isFalse();
    }

    @Test
    void confirmedShareWithPaymentPendingVerify_cannotPay() {
        List<ExpenseShare> shares = List.of(share(3, CHEN, ConfirmStatus.CONFIRMED, SharePaymentStatus.PENDING_VERIFY));
        assertThat(ExpensePermissions.of(expense(ExpenseStatus.ACTIVE), shares, List.of(), CHEN).canPay()).isFalse();
    }

    @Test
    void payer_cannotPayOwnShare() {
        // Even a payer whose share looks CONFIRMED + UNPAID (inconsistent data) must not be offered "pay".
        List<ExpenseShare> shares = List.of(share(1, PAYER, ConfirmStatus.CONFIRMED, SharePaymentStatus.UNPAID));
        assertThat(ExpensePermissions.of(expense(ExpenseStatus.ACTIVE), shares, List.of(), PAYER).canPay()).isFalse();
        assertThat(ExpensePermissions.of(expense(ExpenseStatus.ACTIVE), SHARES, List.of(), PAYER).canPay()).isFalse();
    }

    @Test
    void creator_canEditAndVoid_nonCreator_cannot() {
        PermissionsVO creator = ExpensePermissions.of(expense(ExpenseStatus.ACTIVE), SHARES, List.of(), CREATOR);
        assertThat(creator.canEdit()).isTrue();
        assertThat(creator.canVoid()).isTrue();
        assertThat(creator.canEditAmounts()).isTrue();
        PermissionsVO other = ExpensePermissions.of(expense(ExpenseStatus.ACTIVE), SHARES, List.of(), ZHOU);
        assertThat(other.canEdit()).isFalse();
        assertThat(other.canVoid()).isFalse();
        assertThat(other.canEditAmounts()).isFalse();
    }

    @Test
    void userWithoutShare_hasNoShareActions() {
        PermissionsVO p = ExpensePermissions.of(expense(ExpenseStatus.ACTIVE), SHARES, List.of(), 99L);
        assertThat(p.canConfirm()).isFalse();
        assertThat(p.canDispute()).isFalse();
        assertThat(p.canPay()).isFalse();
    }

    @Test
    void livePaymentExists_canEditAmountsFalse() {
        for (PaymentStatus live : List.of(PaymentStatus.PENDING_VERIFY, PaymentStatus.VERIFIED)) {
            PermissionsVO p = ExpensePermissions.of(expense(ExpenseStatus.ACTIVE), SHARES,
                    List.of(payment(5, 3, PAYER, live)), CREATOR);
            assertThat(p.canEdit()).isTrue();
            assertThat(p.canEditAmounts()).isFalse();
        }
        for (PaymentStatus dead : List.of(PaymentStatus.REJECTED, PaymentStatus.CANCELLED)) {
            PermissionsVO p = ExpensePermissions.of(expense(ExpenseStatus.ACTIVE), SHARES,
                    List.of(payment(5, 3, PAYER, dead)), CREATOR);
            assertThat(p.canEditAmounts()).isTrue();
        }
    }

    @Test
    void payee_seesPendingPaymentIdsInVerifiable() {
        List<Payment> payments = List.of(
                payment(5, 3, PAYER, PaymentStatus.PENDING_VERIFY),
                payment(6, 2, PAYER, PaymentStatus.VERIFIED),
                payment(7, 2, PAYER, PaymentStatus.REJECTED));
        assertThat(ExpensePermissions.of(expense(ExpenseStatus.ACTIVE), SHARES, payments, PAYER).verifiablePaymentIds())
                .containsExactly(5L);
        assertThat(ExpensePermissions.of(expense(ExpenseStatus.ACTIVE), SHARES, payments, CHEN).verifiablePaymentIds())
                .isEmpty();
    }

    @Test
    void voidExpense_allFalse() {
        List<Payment> payments = List.of(payment(5, 3, PAYER, PaymentStatus.PENDING_VERIFY));
        for (long user : new long[]{CREATOR, ZHOU, CHEN}) {
            PermissionsVO p = ExpensePermissions.of(expense(ExpenseStatus.VOID), SHARES, payments, user);
            assertThat(p.canConfirm()).isFalse();
            assertThat(p.canDispute()).isFalse();
            assertThat(p.canPay()).isFalse();
            assertThat(p.canEdit()).isFalse();
            assertThat(p.canEditAmounts()).isFalse();
            assertThat(p.canVoid()).isFalse();
            assertThat(p.verifiablePaymentIds()).isEmpty();
        }
    }
}
