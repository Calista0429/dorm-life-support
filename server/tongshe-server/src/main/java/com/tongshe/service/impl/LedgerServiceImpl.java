package com.tongshe.service.impl;

import com.github.pagehelper.Page;
import com.github.pagehelper.PageHelper;
import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import com.tongshe.common.result.PageResult;
import com.tongshe.mapper.LedgerMapper;
import com.tongshe.mapper.RepairTicketMapper;
import com.tongshe.mapper.RepairUpdateMapper;
import com.tongshe.pojo.dto.ExpenseQuery;
import com.tongshe.pojo.entity.ExpenseEvent;
import com.tongshe.pojo.entity.ExpenseShare;
import com.tongshe.pojo.entity.LedgerExpenseRow;
import com.tongshe.pojo.entity.RepairUpdate;
import com.tongshe.pojo.enums.Role;
import com.tongshe.pojo.enums.SharePaymentStatus;
import com.tongshe.pojo.vo.ExpenseListItemVO;
import com.tongshe.pojo.vo.OverviewVO;
import com.tongshe.pojo.vo.SummaryVO;
import com.tongshe.service.LedgerService;
import com.tongshe.service.RoomService;
import com.tongshe.web.CurrentUser;
import com.tongshe.web.RoomContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class LedgerServiceImpl implements LedgerService {

    private static final Set<String> TABS = Set.of("all", "toConfirm", "unsettled");
    private static final int RECENT_EXPENSES = 5;
    private static final int ACTIVITY = 10;
    private static final BigDecimal ZERO = new BigDecimal("0.00");

    private static final int TASKS_PER_GROUP = 4;

    private final LedgerMapper mapper;
    private final RepairTicketMapper repairTickets;
    private final RepairUpdateMapper repairUpdates;
    private final RoomService roomService;
    private final ObjectMapper json;

    public LedgerServiceImpl(LedgerMapper mapper, RepairTicketMapper repairTickets, RepairUpdateMapper repairUpdates,
                             RoomService roomService, ObjectMapper json) {
        this.repairTickets = repairTickets;
        this.repairUpdates = repairUpdates;
        this.mapper = mapper;
        this.roomService = roomService;
        this.json = json;
    }

    @Override
    @Transactional(readOnly = true)
    public PageResult<ExpenseListItemVO> list(ExpenseQuery query) {
        String tab = query.tab() == null ? "all" : query.tab();
        if (!TABS.contains(tab)) {
            throw new AppException(ErrorCode.VALIDATION, "tab must be all, toConfirm or unsettled");
        }
        PageParams paging = PageParams.of(query.page(), query.pageSize());
        int page = paging.page();
        int pageSize = paging.pageSize();
        // Without a month the "all" tab is unfiltered; the other tabs never look at it.
        LocalDate from = null;
        LocalDate to = null;
        if (query.month() != null) {
            YearMonth month = parseMonth(query.month());
            from = month.atDay(1);
            to = month.atEndOfMonth();
        }
        String pattern = query.q() == null || query.q().isBlank() ? null : "%" + escapeLike(query.q().trim()) + "%";
        boolean includeVoid = Boolean.TRUE.equals(query.includeVoid());

        long roomId = RoomContext.roomId();
        long userId = CurrentUser.id();
        Page<LedgerExpenseRow> rows;
        try (Page<LedgerExpenseRow> started = PageHelper.startPage(page, pageSize)) {
            rows = (Page<LedgerExpenseRow>) mapper.findExpenses(roomId, userId, tab, "all".equals(tab) ? from : null,
                    "all".equals(tab) ? to : null, pattern, includeVoid);
        }
        return new PageResult<>(rows.getTotal(), toItems(rows, userId));
    }

    @Override
    @Transactional(readOnly = true)
    public SummaryVO summary(YearMonth month) {
        long roomId = RoomContext.roomId();
        long userId = CurrentUser.id();
        LocalDate from = month.atDay(1);
        LocalDate to = month.atEndOfMonth();

        Map<String, Object> totals = mapper.monthTotals(roomId, from, to);
        BigDecimal total = money(totals.get("total"));
        int count = ((Number) totals.get("cnt")).intValue();
        int members = mapper.countActiveMembers(roomId);
        BigDecimal perPerson = members == 0 || total.signum() == 0
                ? ZERO : total.divide(BigDecimal.valueOf(members), 2, RoundingMode.HALF_UP);

        Map<SharePaymentStatus, BigDecimal> inMonth = sharesByStatus(roomId, userId, from, to);
        Map<SharePaymentStatus, BigDecimal> allTime = sharesByStatus(roomId, userId, null, null);
        BigDecimal settled = settled(inMonth);
        BigDecimal toPay = inMonth.getOrDefault(SharePaymentStatus.UNPAID, ZERO);
        BigDecimal pendingVerify = inMonth.getOrDefault(SharePaymentStatus.PENDING_VERIFY, ZERO);

        return new SummaryVO(month.toString(), total, count, members, perPerson,
                settled.add(toPay).add(pendingVerify), settled, toPay, pendingVerify,
                mapper.countMyToConfirm(roomId, userId),
                allTime.getOrDefault(SharePaymentStatus.UNPAID, ZERO),
                allTime.getOrDefault(SharePaymentStatus.PENDING_VERIFY, ZERO));
    }

    @Override
    @Transactional(readOnly = true)
    public OverviewVO overview() {
        long roomId = RoomContext.roomId();
        long userId = CurrentUser.id();

        List<LedgerExpenseRow> recent;
        try (Page<LedgerExpenseRow> started = PageHelper.startPage(1, RECENT_EXPENSES, false)) {
            recent = mapper.findExpenses(roomId, userId, "all", null, null, null, false);
        }
        return new OverviewVO(summary(roomService.currentMonth()), mapper.findToConfirm(roomId, userId),
                mapper.findToVerify(roomId, userId), toItems(recent, userId), activity(roomId), repairTasks(roomId, userId));
    }

    /** Q13: REVIEW to-dos first, then FOLLOW, each group newest updated first and capped. */
    private List<OverviewVO.RepairTask> repairTasks(long roomId, long userId) {
        boolean admin = RoomContext.role() == Role.ADMIN;
        List<OverviewVO.RepairTask> tasks = new ArrayList<>();
        repairTickets.findReviewTasks(roomId, userId, admin, TASKS_PER_GROUP).forEach(t ->
                tasks.add(new OverviewVO.RepairTask(t.getId(), t.getTitle(), t.getStatus(), "REVIEW")));
        repairTickets.findFollowTasks(roomId, userId, TASKS_PER_GROUP).forEach(t ->
                tasks.add(new OverviewVO.RepairTask(t.getId(), t.getTitle(), t.getStatus(), "FOLLOW")));
        return tasks;
    }

    /** Q14: the newest expense events and repair updates, merged by time (ties keep each source's order), capped. */
    private List<OverviewVO.ActivityItem> activity(long roomId) {
        List<OverviewVO.ActivityItem> expense = mapper.findRecentEvents(roomId, ACTIVITY).stream()
                .map(this::toActivity).toList();
        List<OverviewVO.ActivityItem> repair = repairUpdates.findRecent(roomId, ACTIVITY).stream()
                .map(this::toActivity).toList();
        List<OverviewVO.ActivityItem> merged = new ArrayList<>(expense.size() + repair.size());
        int i = 0;
        int j = 0;
        while (merged.size() < ACTIVITY && (i < expense.size() || j < repair.size())) {
            boolean takeExpense = j >= repair.size()
                    || (i < expense.size() && !expense.get(i).createdAt().isBefore(repair.get(j).createdAt()));
            merged.add(takeExpense ? expense.get(i++) : repair.get(j++));
        }
        return merged;
    }

    private OverviewVO.ActivityItem toActivity(RepairUpdate u) {
        Map<String, Object> payload = new java.util.LinkedHashMap<>();
        payload.put("fromStatus", u.getFromStatus() == null ? null : u.getFromStatus().name());
        payload.put("toStatus", u.getToStatus() == null ? null : u.getToStatus().name());
        payload.put("note", u.getNote());
        return new OverviewVO.ActivityItem("REPAIR_UPDATE", u.getActorName(), null, null, u.getRepairId(),
                u.getRepairTitle(), payload, u.getCreatedAt());
    }

    private List<ExpenseListItemVO> toItems(List<LedgerExpenseRow> rows, long userId) {
        if (rows.isEmpty()) {
            return Collections.emptyList();
        }
        // One query for every current share of the page, not one per row.
        Map<Long, List<ExpenseShare>> sharesByExpense = mapper
                .findCurrentShares(rows.stream().map(LedgerExpenseRow::getId).toList()).stream()
                .collect(Collectors.groupingBy(ExpenseShare::getExpenseId));
        List<ExpenseListItemVO> items = new ArrayList<>(rows.size());
        for (LedgerExpenseRow r : rows) {
            List<ExpenseShare> shares = sharesByExpense.getOrDefault(r.getId(), List.of());
            ExpenseShare mine = shares.stream().filter(s -> s.getUserId() == userId).findFirst().orElse(null);
            items.add(new ExpenseListItemVO(r.getId(), r.getCode(), r.getTitle(), r.getCategory(), r.getTotalAmount(),
                    r.getPayerId(), r.getPayerName(), r.getOccurredOn(), r.getStatus(),
                    mine == null ? null : mine.getAmount(),
                    mine == null ? null : mine.getConfirmStatus(),
                    mine == null ? null : mine.getPaymentStatus(),
                    ExpenseStates.confirmedCount(shares), shares.size(), ExpenseStates.allConfirmed(shares),
                    ExpenseStates.paymentState(shares, r.getPayerId())));
        }
        return items;
    }

    private OverviewVO.ActivityItem toActivity(ExpenseEvent e) {
        @SuppressWarnings("unchecked")
        Map<String, Object> payload = json.readValue(e.getPayload(), Map.class);
        return new OverviewVO.ActivityItem(e.getType().name(), e.getActorName(), e.getExpenseId(), e.getExpenseTitle(),
                null, null, payload, e.getCreatedAt());
    }

    private Map<SharePaymentStatus, BigDecimal> sharesByStatus(long roomId, long userId, LocalDate from, LocalDate to) {
        return mapper.mySharesByPaymentStatus(roomId, userId, from, to).stream().collect(Collectors.toMap(
                row -> SharePaymentStatus.valueOf((String) row.get("status")), row -> money(row.get("amount")),
                BigDecimal::add));
    }

    private static BigDecimal settled(Map<SharePaymentStatus, BigDecimal> byStatus) {
        return byStatus.getOrDefault(SharePaymentStatus.SETTLED, ZERO).add(byStatus.getOrDefault(SharePaymentStatus.ADVANCED, ZERO));
    }

    private static BigDecimal money(Object value) {
        return ((BigDecimal) value).setScale(2, RoundingMode.UNNECESSARY);
    }

    public static YearMonth parseMonth(String text) {
        try {
            return YearMonth.parse(text);
        } catch (DateTimeParseException e) {
            throw new AppException(ErrorCode.VALIDATION, "month must be YYYY-MM");
        }
    }

    private static String escapeLike(String text) {
        return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
