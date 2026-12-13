package com.tongshe.service.impl;

import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import com.tongshe.common.money.Money;
import com.tongshe.common.split.ShareCalculator;
import com.tongshe.mapper.ExpenseEventMapper;
import com.tongshe.mapper.ExpenseItemMapper;
import com.tongshe.mapper.ExpenseMapper;
import com.tongshe.mapper.ExpenseShareMapper;
import com.tongshe.mapper.PaymentMapper;
import com.tongshe.mapper.RepairTicketMapper;
import com.tongshe.mapper.RoomMapper;
import com.tongshe.mapper.RoomMemberMapper;
import com.tongshe.mapper.UserMapper;
import com.tongshe.pojo.dto.ExpenseUpdateDTO;
import com.tongshe.pojo.dto.ExpenseUpsertDTO;
import com.tongshe.pojo.entity.Expense;
import com.tongshe.pojo.entity.ExpenseEvent;
import com.tongshe.pojo.entity.ExpenseItem;
import com.tongshe.pojo.entity.ExpenseShare;
import com.tongshe.pojo.entity.Payment;
import com.tongshe.pojo.entity.RepairTicket;
import com.tongshe.pojo.entity.User;
import com.tongshe.pojo.enums.ConfirmStatus;
import com.tongshe.pojo.enums.EventType;
import com.tongshe.pojo.enums.ExpenseStatus;
import com.tongshe.pojo.enums.PaymentStatus;
import com.tongshe.pojo.enums.RepairStatus;
import com.tongshe.pojo.enums.SharePaymentStatus;
import com.tongshe.pojo.enums.SplitMethod;
import com.tongshe.pojo.vo.AttachmentVO;
import com.tongshe.pojo.vo.EventVO;
import com.tongshe.pojo.vo.ExpenseDetailVO;
import com.tongshe.pojo.vo.ItemVO;
import com.tongshe.pojo.vo.PaymentVO;
import com.tongshe.pojo.vo.PersonVO;
import com.tongshe.pojo.vo.RepairRefVO;
import com.tongshe.pojo.vo.ShareVO;
import com.tongshe.service.AttachmentService;
import com.tongshe.service.ExpenseService;
import com.tongshe.service.RoomService;
import com.tongshe.web.CurrentUser;
import com.tongshe.web.RoomContext;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class ExpenseServiceImpl implements ExpenseService {

    static final int MAX_TITLE = 40;
    static final int MAX_NOTE = 200;
    static final int MAX_REASON = 200;

    private final ExpenseMapper expenseMapper;
    private final ExpenseShareMapper shareMapper;
    private final PaymentMapper paymentMapper;
    private final ExpenseEventMapper eventMapper;
    private final ExpenseItemMapper itemMapper;
    private final RepairTicketMapper repairMapper;
    private final RoomMapper roomMapper;
    private final RoomMemberMapper memberMapper;
    private final UserMapper userMapper;
    private final AttachmentService attachmentService;
    private final RoomService roomService;
    private final ExpenseCodeGenerator codeGenerator;
    private final ExpenseEventRecorder events;
    private final ObjectMapper json;
    private final Clock clock;

    public ExpenseServiceImpl(ExpenseMapper expenseMapper, ExpenseShareMapper shareMapper, PaymentMapper paymentMapper,
                              ExpenseEventMapper eventMapper, ExpenseItemMapper itemMapper, RepairTicketMapper repairMapper,
                              RoomMapper roomMapper, RoomMemberMapper memberMapper,
                              UserMapper userMapper, AttachmentService attachmentService, RoomService roomService,
                              ExpenseCodeGenerator codeGenerator, ExpenseEventRecorder events, ObjectMapper json,
                              Clock clock) {
        this.expenseMapper = expenseMapper;
        this.shareMapper = shareMapper;
        this.paymentMapper = paymentMapper;
        this.eventMapper = eventMapper;
        this.itemMapper = itemMapper;
        this.repairMapper = repairMapper;
        this.roomMapper = roomMapper;
        this.memberMapper = memberMapper;
        this.userMapper = userMapper;
        this.attachmentService = attachmentService;
        this.roomService = roomService;
        this.codeGenerator = codeGenerator;
        this.events = events;
        this.json = json;
        this.clock = clock;
    }

    @Override
    @Transactional
    public ExpenseDetailVO create(ExpenseUpsertDTO dto) {
        long roomId = RoomContext.roomId();
        long creatorId = CurrentUser.id();

        ValidInput in = validate(dto);
        requireDateAndAttachment(roomId, in);

        // Serialize creations per room so "read the highest code, insert the next" cannot race (R12), and so a member
        // cannot leave between the participant check and the insert (M11).
        // Lock order is room, then ticket, everywhere (repair create locks the room before reading its codes).
        roomMapper.lockById(roomId);
        requireCallerActive(roomId);
        requireActiveMembers(roomId, in);
        requireLinkableRepair(roomId, dto.repairId());

        Instant now = clock.instant();
        Expense expense = Expense.builder()
                .roomId(roomId)
                .code(codeGenerator.next(roomId, in.occurredOn()))
                .title(in.title())
                .category(dto.category())
                .totalAmount(in.total())
                .payerId(in.payerId())
                .occurredOn(in.occurredOn())
                .note(in.note())
                .splitMethod(dto.splitMethod())
                .attachmentId(in.attachmentId())
                .repairId(dto.repairId())
                .version(1)
                .status(ExpenseStatus.ACTIVE)
                .createdBy(creatorId)
                .createdAt(now)
                .updatedAt(now)
                .build();
        insertWithRetry(expense);

        insertShares(expense, 1, in);
        insertItems(expense.getId(), in.items());

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("amount", Money.format(in.total()));
        payload.put("participantCount", in.shares().size());
        if (!in.items().isEmpty()) {
            payload.put("itemCount", in.items().size());
        }
        events.record(expense.getId(), EventType.CREATED, payload);

        return detail(expense.getId());
    }


    private void requireActiveMembers(long roomId, ValidInput in) {
        requireActiveMember(roomId, in.payerId(), "Payer");
        for (Long userId : in.shares().keySet()) {
            requireActiveMember(roomId, userId, "Participant");
        }
    }

    private void requireDateAndAttachment(long roomId, ValidInput in) {
        if (in.occurredOn().isAfter(roomService.today())) {
            throw new AppException(ErrorCode.VALIDATION, "The date cannot be in the future");
        }
        if (in.attachmentId() != null) {
            attachmentService.requireInRoom(in.attachmentId(), roomId);
        }
    }

    /** Q12: a linked ticket must be in this room and not withdrawn (DONE is fine). Locks the ticket so a withdraw (Q6) serializes with this link. */
    private void requireLinkableRepair(long roomId, Long repairId) {
        if (repairId == null) {
            return;
        }
        RepairTicket ticket = repairMapper.lockInRoom(repairId, roomId);
        if (ticket == null) {
            throw new AppException(ErrorCode.VALIDATION, "This repair can't be linked");
        }
        if (ticket.getStatus() == RepairStatus.CANCELLED) {
            throw new AppException(ErrorCode.INVALID_STATE, "This repair was withdrawn");
        }
    }

    private void insertItems(long expenseId, List<ExpenseItem> items) {
        for (ExpenseItem item : items) {
            item.setExpenseId(expenseId);
            itemMapper.insert(item);
        }
    }

    /** Items as {name, quantity, amount} maps for the activity log. */
    private static List<Map<String, Object>> itemSnapshot(List<ExpenseItem> items) {
        return items.stream().map(i -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("name", i.getName());
            m.put("quantity", i.getQuantity());
            m.put("amount", Money.format(i.getAmount()));
            return m;
        }).toList();
    }

    /** P3: same rows in the same order, comparing normalised values. */
    private static boolean sameItems(List<ExpenseItem> a, List<ExpenseItem> b) {
        if (a.size() != b.size()) {
            return false;
        }
        for (int i = 0; i < a.size(); i++) {
            ExpenseItem x = a.get(i);
            ExpenseItem y = b.get(i);
            if (!x.getName().equals(y.getName()) || !java.util.Objects.equals(x.getQuantity(), y.getQuantity())
                    || x.getAmount().compareTo(y.getAmount()) != 0) {
                return false;
            }
        }
        return true;
    }

    /** R4: the original creator's share is CONFIRMED and the payer's is ADVANCED; everyone else PENDING and UNPAID. */
    private void insertShares(Expense expense, int version, ValidInput in) {
        in.shares().forEach((userId, amount) -> shareMapper.insert(ExpenseShare.builder()
                .expenseId(expense.getId())
                .expenseVersion(version)
                .userId(userId)
                .amount(amount)
                .confirmStatus(userId.equals(expense.getCreatedBy()) ? ConfirmStatus.CONFIRMED : ConfirmStatus.PENDING)
                .paymentStatus(userId == in.payerId() ? SharePaymentStatus.ADVANCED : SharePaymentStatus.UNPAID)
                .build()));
    }

    @Override
    @Transactional
    public ExpenseDetailVO update(long expenseId, ExpenseUpdateDTO dto) {
        long roomId = RoomContext.roomId();
        if (dto == null || dto.version() == null) {
            throw new AppException(ErrorCode.VALIDATION, "version is required");
        }
        // Room lock first, then the expense row (M11), so a leave cannot slip in between the checks and the writes.
        roomMapper.lockById(roomId);
        requireCallerActive(roomId);
        Expense expense = expenseMapper.lockInRoom(expenseId, roomId);
        if (expense == null) {
            throw new AppException(ErrorCode.NOT_FOUND);
        }
        if (!ExpensePermissions.isActive(expense)) {
            throw new AppException(ErrorCode.INVALID_STATE, "This expense has been voided");
        }
        if (dto.version().intValue() != expense.getVersion()) {
            throw new AppException(ErrorCode.VERSION_CONFLICT,
                    "This expense was updated by someone else. Reload to see the latest version.");
        }
        if (!ExpensePermissions.canEdit(expense, CurrentUser.id())) {
            throw new AppException(ErrorCode.FORBIDDEN_ACTION, "Only the person who registered this expense can edit it");
        }

        if (dto.items() == null) {
            // PUT replaces the whole item list; leaving it out would silently delete every item (empty array = none).
            throw new AppException(ErrorCode.VALIDATION, "items is required");
        }
        ValidInput in = validate(dto.toUpsert());
        requireDateAndAttachment(roomId, in);
        List<ExpenseShare> oldShares = shareMapper.findByVersion(expenseId, expense.getVersion());
        boolean reconfirm = changesReconfirmFields(expense, oldShares, dto, in);
        if (reconfirm) {
            requireActiveMembers(roomId, in);
            if (ExpensePermissions.hasLivePayment(paymentMapper.findLiveByExpense(expenseId))) {
                throw new AppException(ErrorCode.EXPENSE_LOCKED, "A payment has been recorded, so amounts and "
                        + "participants can't change. Void and re-register instead.");
            }
        }

        int newVersion = expense.getVersion() + 1;
        // Keep what the re-confirm fields were, so the activity log can show the old snapshot (spec 4.4).
        BigDecimal oldAmount = expense.getTotalAmount();
        long oldPayerId = expense.getPayerId();
        boolean amountChanged = in.total().compareTo(oldAmount) != 0;
        boolean payerChanged = in.payerId() != oldPayerId;
        expense.setTitle(in.title());
        expense.setCategory(dto.category());
        expense.setTotalAmount(in.total());
        expense.setPayerId(in.payerId());
        expense.setOccurredOn(in.occurredOn());
        expense.setNote(in.note());
        expense.setSplitMethod(dto.splitMethod());
        expense.setAttachmentId(in.attachmentId());
        expense.setVersion(newVersion);
        expense.setUpdatedAt(clock.instant());
        expenseMapper.updateFields(expense);

        List<ExpenseItem> oldItems = itemMapper.findByExpense(expenseId);
        boolean itemsChanged = !sameItems(oldItems, in.items());
        itemMapper.deleteByExpense(expenseId);
        insertItems(expenseId, in.items());

        if (reconfirm) {
            insertShares(expense, newVersion, in);
        } else {
            for (ExpenseShare old : oldShares) {
                ExpenseShare carried = ExpenseShare.builder()
                        .expenseId(expenseId).expenseVersion(newVersion).userId(old.getUserId())
                        .amount(old.getAmount()).confirmStatus(old.getConfirmStatus())
                        .paymentStatus(old.getPaymentStatus()).build();
                shareMapper.insert(carried);
                paymentMapper.repoint(old.getId(), carried.getId()); // R-12
            }
        }

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("version", newVersion);
        payload.put("reconfirm", reconfirm);
        if (amountChanged) {
            payload.put("fromAmount", oldAmount.toPlainString());
            payload.put("toAmount", in.total().toPlainString());
        }
        if (payerChanged) {
            payload.put("fromPayerName", person(oldPayerId).name());
            payload.put("toPayerName", person(in.payerId()).name());
        }
        if (itemsChanged) {
            payload.put("fromItems", itemSnapshot(oldItems));
            payload.put("toItems", itemSnapshot(in.items()));
        }
        events.record(expenseId, EventType.UPDATED, payload);
        return detail(expenseId);
    }

    /** R-14: compares normalised values, not representations. The new shares encode participants and CUSTOM amounts. */
    private static boolean changesReconfirmFields(Expense expense, List<ExpenseShare> oldShares, ExpenseUpdateDTO dto,
                                                  ValidInput in) {
        if (in.total().compareTo(expense.getTotalAmount()) != 0
                || in.payerId() != expense.getPayerId()
                || dto.splitMethod() != expense.getSplitMethod()
                || oldShares.size() != in.shares().size()) {
            return true;
        }
        for (ExpenseShare old : oldShares) {
            BigDecimal next = in.shares().get(old.getUserId());
            if (next == null || next.compareTo(old.getAmount()) != 0) {
                return true;
            }
        }
        return false;
    }

    @Override
    @Transactional
    public ExpenseDetailVO voidExpense(long expenseId, String reason) {
        Expense expense = expenseMapper.lockInRoom(expenseId, RoomContext.roomId());
        if (expense == null) {
            throw new AppException(ErrorCode.NOT_FOUND);
        }
        if (!ExpensePermissions.isActive(expense)) {
            throw new AppException(ErrorCode.INVALID_STATE, "This expense has already been voided");
        }
        if (!ExpensePermissions.canVoid(expense, CurrentUser.id())) {
            throw new AppException(ErrorCode.FORBIDDEN_ACTION, "Only the person who registered this expense can void it");
        }
        String text = reason == null ? "" : reason.strip();
        if (text.isEmpty() || text.length() > MAX_REASON) {
            throw new AppException(ErrorCode.VALIDATION, "Reason must be 1 to " + MAX_REASON + " characters");
        }

        int cancelled = 0;
        for (Payment p : paymentMapper.findLiveByExpense(expenseId)) {
            if (p.getStatus() == PaymentStatus.PENDING_VERIFY && paymentMapper.cancelPending(p.getId()) == 1) {
                shareMapper.resetUnpaid(p.getShareId());
                cancelled++;
            }
        }
        expenseMapper.markVoid(expenseId, text, clock.instant());

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("reason", text);
        payload.put("cancelledPayments", cancelled);
        events.record(expenseId, EventType.VOIDED, payload);
        return detail(expenseId);
    }

    /**
     * R12: retry once on a duplicate code. Caught here, inside the transaction, so it is not marked rollback-only (MySQL
     * rolls back just the failed statement). A second duplicate is reported as a plain IllegalStateException so that
     * IdempotencyService does not mistake it for a lost idempotency-key race.
     */
    private void insertWithRetry(Expense expense) {
        try {
            expenseMapper.insert(expense);
        } catch (DuplicateKeyException first) {
            expense.setCode(codeGenerator.next(expense.getRoomId(), expense.getOccurredOn()));
            try {
                expenseMapper.insert(expense);
            } catch (DuplicateKeyException second) {
                throw new IllegalStateException("Could not allocate an expense code", second);
            }
        }
    }

    @Override
    @Transactional
    public ExpenseDetailVO confirm(long expenseId, Integer version) {
        Expense expense = lockForShareAction(expenseId, version);
        ExpenseShare mine = currentShare(expense);
        if (mine.getConfirmStatus() == ConfirmStatus.CONFIRMED) {
            return detail(expenseId); // R9: confirming again is a no-op
        }
        if (!ExpensePermissions.canConfirm(expense, mine)) {
            throw new AppException(ErrorCode.INVALID_STATE);
        }
        if (shareMapper.confirm(mine.getId()) == 1) {
            events.record(expenseId, EventType.CONFIRMED, Map.of());
        }
        return detail(expenseId);
    }

    @Override
    @Transactional
    public ExpenseDetailVO dispute(long expenseId, Integer version, String reason) {
        Expense expense = lockForShareAction(expenseId, version);
        ExpenseShare mine = currentShare(expense);
        String text = reason == null ? "" : reason.strip();
        if (text.isEmpty() || text.length() > MAX_REASON) {
            throw new AppException(ErrorCode.VALIDATION, "Reason must be 1 to " + MAX_REASON + " characters");
        }
        if (!ExpensePermissions.canDispute(expense, mine)) {
            throw new AppException(ErrorCode.INVALID_STATE, "Only a share waiting for your confirmation can be disputed");
        }
        if (shareMapper.dispute(mine.getId()) == 1) {
            events.record(expenseId, EventType.DISPUTED, Map.of("reason", text));
        }
        return detail(expenseId);
    }

    /** R-13 and the ruled check order: 404, VOID, stale version. The caller's share is checked next by currentShare. */
    private Expense lockForShareAction(long expenseId, Integer version) {
        if (version == null) {
            throw new AppException(ErrorCode.VALIDATION, "version is required");
        }
        Expense expense = expenseMapper.lockInRoom(expenseId, RoomContext.roomId());
        if (expense == null) {
            throw new AppException(ErrorCode.NOT_FOUND);
        }
        if (expense.getStatus() != ExpenseStatus.ACTIVE) {
            throw new AppException(ErrorCode.INVALID_STATE, "This expense has been voided");
        }
        if (version.intValue() != expense.getVersion()) {
            throw new AppException(ErrorCode.VERSION_CONFLICT,
                    "This expense was updated. Review the new amounts before confirming.");
        }
        return expense;
    }

    private ExpenseShare currentShare(Expense expense) {
        ExpenseShare mine = ExpensePermissions.shareOf(
                shareMapper.findByVersion(expense.getId(), expense.getVersion()), CurrentUser.id());
        if (mine == null) {
            throw new AppException(ErrorCode.FORBIDDEN_ACTION, "You are not part of this expense");
        }
        return mine;
    }

    @Override
    @Transactional(readOnly = true)
    public ExpenseDetailVO detail(long expenseId) {
        Expense expense = expenseMapper.findInRoom(expenseId, RoomContext.roomId());
        if (expense == null) {
            throw new AppException(ErrorCode.NOT_FOUND);
        }
        List<ExpenseShare> shares = shareMapper.findByVersion(expense.getId(), expense.getVersion());
        List<Payment> livePayments = paymentMapper.findLiveByExpense(expense.getId());

        List<ShareVO> shareVos = shares.stream().map(s -> new ShareVO(
                s.getId(), s.getUserId(), s.getUserName(), s.getAmount(), s.getConfirmStatus(), s.getPaymentStatus(),
                s.getUserId().equals(expense.getPayerId()),
                livePayments.stream().filter(p -> p.getShareId().equals(s.getId())).findFirst()
                        .map(ExpenseServiceImpl::toVo).orElse(null))).toList();

        List<EventVO> eventVos = eventMapper.findByExpense(expense.getId()).stream().map(this::toVo).toList();

        AttachmentVO attachment = null;
        if (expense.getAttachmentId() != null) {
            var a = attachmentService.requireInRoom(expense.getAttachmentId(), expense.getRoomId());
            attachment = new AttachmentVO(a.getId(), a.getFileName(), a.getContentType(), a.getSize());
        }

        List<ItemVO> items = itemMapper.findByExpense(expense.getId()).stream()
                .map(i -> new ItemVO(i.getId(), i.getName(), i.getQuantity(), i.getAmount())).toList();

        return new ExpenseDetailVO(expense.getId(), expense.getCode(), expense.getTitle(), expense.getCategory(),
                expense.getTotalAmount(), person(expense.getPayerId()), expense.getOccurredOn(), expense.getNote(),
                attachment, expense.getSplitMethod(), expense.getVersion(), expense.getStatus(),
                expense.getVoidReason(), person(expense.getCreatedBy()), expense.getCreatedAt(),
                ExpenseStates.confirmedCount(shares), shares.size(), ExpenseStates.allConfirmed(shares),
                ExpenseStates.paymentState(shares, expense.getPayerId()), shareVos, eventVos,
                ExpensePermissions.of(expense, shares, livePayments, CurrentUser.id()), items, repairRef(expense));
    }

    private RepairRefVO repairRef(Expense expense) {
        if (expense.getRepairId() == null) {
            return null;
        }
        RepairTicket t = repairMapper.findInRoom(expense.getRepairId(), expense.getRoomId());
        return t == null ? null : new RepairRefVO(t.getId(), t.getCode(), t.getTitle(), t.getStatus());
    }

    /** Everything parsed and checked that does not need the database. */
    private record ValidInput(String title, BigDecimal total, long payerId, java.time.LocalDate occurredOn,
                              String note, Long attachmentId, Map<Long, BigDecimal> shares,
                              List<ExpenseItem> items) {
    }

    private ValidInput validate(ExpenseUpsertDTO dto) {
        if (dto == null) {
            throw new AppException(ErrorCode.VALIDATION, "Request is malformed");
        }
        String title = dto.title() == null ? "" : dto.title().strip();
        if (title.isEmpty() || title.length() > MAX_TITLE) {
            throw new AppException(ErrorCode.VALIDATION, "Title must be 1 to " + MAX_TITLE + " characters");
        }
        String note = dto.note() == null || dto.note().isBlank() ? null : dto.note().strip();
        if (note != null && note.length() > MAX_NOTE) {
            throw new AppException(ErrorCode.VALIDATION, "Note must be at most " + MAX_NOTE + " characters");
        }
        BigDecimal total = Money.parse(dto.amount());
        if (dto.category() == null) {
            throw new AppException(ErrorCode.VALIDATION, "Choose a category");
        }
        if (dto.splitMethod() == null) {
            throw new AppException(ErrorCode.VALIDATION, "Choose a split method");
        }
        if (dto.payerId() == null) {
            throw new AppException(ErrorCode.VALIDATION, "Choose who paid");
        }
        if (dto.occurredOn() == null) {
            throw new AppException(ErrorCode.VALIDATION, "Choose the date of the expense");
        }
        List<ExpenseUpsertDTO.Participant> participants = dto.participants();
        if (participants == null || participants.isEmpty()) {
            throw new AppException(ErrorCode.VALIDATION, "Choose at least one participant");
        }
        Set<Long> seen = new HashSet<>();
        for (ExpenseUpsertDTO.Participant p : participants) {
            if (p == null || p.userId() == null) {
                throw new AppException(ErrorCode.VALIDATION, "Every participant needs a user");
            }
            if (!seen.add(p.userId())) {
                throw new AppException(ErrorCode.VALIDATION, "Participants must be unique");
            }
        }

        Map<Long, BigDecimal> shares;
        if (dto.splitMethod() == SplitMethod.EQUAL) {
            shares = ShareCalculator.equal(total, seen);
        } else {
            Map<Long, BigDecimal> amounts = new LinkedHashMap<>();
            for (ExpenseUpsertDTO.Participant p : participants) {
                if (p.amount() == null) {
                    throw new AppException(ErrorCode.VALIDATION, "Enter an amount for every participant");
                }
                amounts.put(p.userId(), Money.parse(p.amount()));
            }
            shares = ShareCalculator.custom(total, amounts);
        }
        return new ValidInput(title, total, dto.payerId(), dto.occurredOn(), note, dto.attachmentId(), shares,
                ExpenseItems.validate(dto.items(), total));
    }

    /** M11: the caller may have left since the room interceptor looked; checked again under the room lock. */
    private void requireCallerActive(long roomId) {
        if (memberMapper.findActive(roomId, CurrentUser.id()) == null) {
            throw new AppException(ErrorCode.FORBIDDEN_ROOM);
        }
    }

    private void requireActiveMember(long roomId, long userId, String role) {
        if (memberMapper.findActive(roomId, userId) == null) {
            User user = userMapper.findById(userId);
            String who = user == null ? role : role + " " + user.getName();
            throw new AppException(ErrorCode.VALIDATION, who + " is not an active member of this room");
        }
    }

    private PersonVO person(long userId) {
        User user = userMapper.findById(userId);
        return new PersonVO(userId, user == null ? "" : user.getName());
    }

    private static PaymentVO toVo(Payment p) {
        return new PaymentVO(p.getId(), p.getAmount(), p.getPayeeName(), p.getPaidAt(), p.getMethod(), p.getStatus(),
                p.getAttachmentId());
    }

    @SuppressWarnings("unchecked")
    private EventVO toVo(ExpenseEvent e) {
        return new EventVO(e.getId(), e.getType(), e.getActorName(), json.readValue(e.getPayload(), Map.class),
                e.getCreatedAt());
    }
}
