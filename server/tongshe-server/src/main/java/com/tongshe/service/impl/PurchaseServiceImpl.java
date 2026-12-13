package com.tongshe.service.impl;

import com.github.pagehelper.Page;
import com.github.pagehelper.PageHelper;
import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import com.tongshe.common.result.PageResult;
import com.tongshe.mapper.ExpenseItemMapper;
import com.tongshe.mapper.LedgerMapper;
import com.tongshe.mapper.PurchaseMapper;
import com.tongshe.pojo.entity.ExpenseItem;
import com.tongshe.pojo.entity.ExpenseShare;
import com.tongshe.pojo.entity.LedgerExpenseRow;
import com.tongshe.pojo.vo.PurchaseCardVO;
import com.tongshe.service.PurchaseService;
import com.tongshe.web.RoomContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class PurchaseServiceImpl implements PurchaseService {

    private static final int MAX_PAGE_SIZE = 50;
    private static final int CARD_ITEMS = 3;

    private final PurchaseMapper purchaseMapper;
    private final ExpenseItemMapper itemMapper;
    private final LedgerMapper ledgerMapper;

    public PurchaseServiceImpl(PurchaseMapper purchaseMapper, ExpenseItemMapper itemMapper, LedgerMapper ledgerMapper) {
        this.purchaseMapper = purchaseMapper;
        this.itemMapper = itemMapper;
        this.ledgerMapper = ledgerMapper;
    }

    @Override
    @Transactional(readOnly = true)
    public PageResult<PurchaseCardVO> list(Integer page, Integer pageSize) {
        int p = page == null ? 1 : page;
        int size = pageSize == null ? 10 : pageSize;
        if (p < 1 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new AppException(ErrorCode.VALIDATION, "page must be >= 1 and pageSize 1.." + MAX_PAGE_SIZE);
        }
        Page<LedgerExpenseRow> rows;
        try (Page<LedgerExpenseRow> started = PageHelper.startPage(p, size)) {
            rows = (Page<LedgerExpenseRow>) purchaseMapper.findPurchases(RoomContext.roomId());
        }
        return new PageResult<>(rows.getTotal(), toCards(rows));
    }

    private List<PurchaseCardVO> toCards(List<LedgerExpenseRow> rows) {
        if (rows.isEmpty()) {
            return Collections.emptyList();
        }
        // One query each for the items and the current shares of the whole page.
        List<Long> ids = rows.stream().map(LedgerExpenseRow::getId).toList();
        Map<Long, List<ExpenseItem>> items = itemMapper.findByExpenses(ids).stream()
                .collect(Collectors.groupingBy(ExpenseItem::getExpenseId));
        Map<Long, List<ExpenseShare>> shares = ledgerMapper.findCurrentShares(ids).stream()
                .collect(Collectors.groupingBy(ExpenseShare::getExpenseId));
        List<PurchaseCardVO> cards = new ArrayList<>(rows.size());
        for (LedgerExpenseRow r : rows) {
            List<ExpenseItem> all = items.getOrDefault(r.getId(), List.of());
            List<ExpenseShare> current = shares.getOrDefault(r.getId(), List.of());
            cards.add(new PurchaseCardVO(r.getId(), r.getCode(), r.getTitle(), r.getPayerName(), r.getOccurredOn(),
                    r.getTotalAmount(), all.size(),
                    all.stream().limit(CARD_ITEMS).map(i -> new PurchaseCardVO.Item(i.getName(), i.getQuantity(),
                            i.getAmount())).toList(),
                    ExpenseStates.settledCount(current), current.size(),
                    ExpenseStates.paymentState(current, r.getPayerId())));
        }
        return cards;
    }
}
