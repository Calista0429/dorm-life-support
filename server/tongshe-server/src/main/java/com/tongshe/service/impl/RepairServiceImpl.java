package com.tongshe.service.impl;

import com.github.pagehelper.Page;
import com.github.pagehelper.PageHelper;
import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import com.tongshe.common.result.PageResult;
import com.tongshe.mapper.ExpenseMapper;
import com.tongshe.mapper.LedgerMapper;
import com.tongshe.mapper.RepairPhotoMapper;
import com.tongshe.mapper.RepairTicketMapper;
import com.tongshe.mapper.RepairUpdateMapper;
import com.tongshe.mapper.RoomMapper;
import com.tongshe.mapper.UserMapper;
import com.tongshe.pojo.dto.RepairAssigneeDTO;
import com.tongshe.pojo.dto.RepairCreateDTO;
import com.tongshe.pojo.dto.RepairStatusDTO;
import com.tongshe.pojo.entity.Attachment;
import com.tongshe.pojo.entity.Expense;
import com.tongshe.pojo.entity.ExpenseShare;
import com.tongshe.pojo.entity.RepairPhoto;
import com.tongshe.pojo.entity.RepairTicket;
import com.tongshe.pojo.entity.RepairUpdate;
import com.tongshe.pojo.entity.User;
import com.tongshe.pojo.enums.RepairStatus;
import com.tongshe.pojo.enums.Role;
import com.tongshe.pojo.vo.AttachmentVO;
import com.tongshe.pojo.vo.LinkedExpenseVO;
import com.tongshe.pojo.vo.PersonVO;
import com.tongshe.pojo.vo.RepairBoardVO;
import com.tongshe.pojo.vo.RepairCardVO;
import com.tongshe.pojo.vo.RepairDetailVO;
import com.tongshe.pojo.vo.RepairUpdateVO;
import com.tongshe.service.AttachmentService;
import com.tongshe.service.RepairService;
import com.tongshe.service.RoomService;
import com.tongshe.web.CurrentUser;
import com.tongshe.web.RoomContext;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class RepairServiceImpl implements RepairService {

    static final int MAX_TITLE = 40;
    static final int MAX_LOCATION = 40;
    static final int MAX_DESCRIPTION = 500;
    static final int MAX_NOTE = 200;
    static final int MAX_ASSIGNEE = 20;
    private static final int BOARD_DONE = 20;
    private static final Set<String> PHOTO_TYPES = Set.of("image/jpeg", "image/png");

    private final RepairTicketMapper ticketMapper;
    private final RepairPhotoMapper photoMapper;
    private final RepairUpdateMapper updateMapper;
    private final ExpenseMapper expenseMapper;
    private final LedgerMapper ledgerMapper;
    private final RoomMapper roomMapper;
    private final UserMapper userMapper;
    private final AttachmentService attachmentService;
    private final RoomService roomService;
    private final RepairCodeGenerator codeGenerator;
    private final Clock clock;

    public RepairServiceImpl(RepairTicketMapper ticketMapper, RepairPhotoMapper photoMapper,
                             RepairUpdateMapper updateMapper, ExpenseMapper expenseMapper, LedgerMapper ledgerMapper,
                             RoomMapper roomMapper, UserMapper userMapper, AttachmentService attachmentService,
                             RoomService roomService, RepairCodeGenerator codeGenerator, Clock clock) {
        this.ticketMapper = ticketMapper;
        this.photoMapper = photoMapper;
        this.updateMapper = updateMapper;
        this.expenseMapper = expenseMapper;
        this.ledgerMapper = ledgerMapper;
        this.roomMapper = roomMapper;
        this.userMapper = userMapper;
        this.attachmentService = attachmentService;
        this.roomService = roomService;
        this.codeGenerator = codeGenerator;
        this.clock = clock;
    }

    /** Q4: the ticket's reporter, or an ACTIVE admin of the room (the room guard already ensures the caller is active). */
    boolean isReviewer(RepairTicket t) {
        return t.getReporterId() == CurrentUser.id() || RoomContext.role() == Role.ADMIN;
    }

    @Override
    @Transactional
    public RepairDetailVO create(RepairCreateDTO dto) {
        long roomId = RoomContext.roomId();
        if (dto == null) {
            throw new AppException(ErrorCode.VALIDATION, "Request is malformed");
        }
        String title = text(dto.title(), MAX_TITLE, "Title");
        String location = text(dto.location(), MAX_LOCATION, "Location");
        String description = text(dto.description(), MAX_DESCRIPTION, "Description");
        List<Long> photoIds = dto.photoAttachmentIds() == null ? List.of() : dto.photoAttachmentIds();
        if (photoIds.size() > RepairRules.MAX_PHOTOS) {
            throw new AppException(ErrorCode.VALIDATION, "A ticket can have at most " + RepairRules.MAX_PHOTOS + " photos");
        }
        if (photoIds.stream().anyMatch(java.util.Objects::isNull) || new HashSet<>(photoIds).size() != photoIds.size()) {
            throw new AppException(ErrorCode.VALIDATION, "Photos must be distinct");
        }
        for (Long photoId : photoIds) {
            requirePhoto(photoId, roomId);
        }

        // Serialize creations per room so "read the highest code, insert the next" cannot race (Q2).
        roomMapper.lockById(roomId);

        Instant now = clock.instant();
        RepairTicket ticket = RepairTicket.builder()
                .roomId(roomId)
                .code(codeGenerator.next(roomId, roomService.today()))
                .title(title)
                .location(location)
                .description(description)
                .status(RepairStatus.SUBMITTED)
                .reporterId(CurrentUser.id())
                .createdAt(now)
                .updatedAt(now)
                .build();
        insertWithRetry(ticket);
        for (Long photoId : photoIds) {
            photoMapper.insert(RepairPhoto.builder().repairId(ticket.getId()).attachmentId(photoId).createdAt(now).build());
        }
        updateMapper.insert(RepairUpdate.builder().roomId(roomId).repairId(ticket.getId()).actorId(CurrentUser.id())
                .fromStatus(null).toStatus(RepairStatus.SUBMITTED).createdAt(now).build());
        return detail(ticket.getId());
    }

    @Override
    @Transactional
    public RepairDetailVO changeStatus(long id, RepairStatusDTO dto) {
        long roomId = RoomContext.roomId();
        if (dto == null || dto.expectedStatus() == null || dto.toStatus() == null) {
            throw new AppException(ErrorCode.VALIDATION, "Request is malformed");
        }
        // Ruling 4: every check runs on the locked row, so withdraw and cost linking serialize on the ticket.
        RepairTicket ticket = lockTicket(id, roomId);
        RepairStatus expected = dto.expectedStatus();
        RepairStatus to = dto.toStatus();
        if (!RepairRules.isEdge(expected, to)) {
            throw new AppException(ErrorCode.INVALID_STATE);
        }
        if (RepairRules.needsReviewer(expected, to) && !isReviewer(ticket)) {
            throw new AppException(ErrorCode.FORBIDDEN_ACTION);
        }
        String note = RepairRules.needsReason(expected, to) ? text(dto.note(), MAX_NOTE, "Reason") : optionalNote(dto.note());
        if (ticket.getStatus() != expected) {
            throw new AppException(ErrorCode.REPAIR_UPDATED);
        }
        if (to == RepairStatus.CANCELLED && !expenseMapper.findActiveByRepair(roomId, id).isEmpty()) {
            throw new AppException(ErrorCode.INVALID_STATE, "Void the linked repair costs first.");
        }
        Instant now = clock.instant();
        Instant closedAt = to == RepairStatus.DONE || to == RepairStatus.CANCELLED ? now : null;
        if (ticketMapper.transition(id, roomId, expected, to, now, closedAt) == 0) {
            throw new AppException(ErrorCode.REPAIR_UPDATED);
        }
        updateMapper.insert(RepairUpdate.builder().roomId(roomId).repairId(id).actorId(CurrentUser.id())
                .fromStatus(expected).toStatus(to).note(note).createdAt(now).build());
        return detail(id);
    }

    @Override
    @Transactional
    public RepairDetailVO addNote(long id, String note) {
        long roomId = RoomContext.roomId();
        String text = text(note, MAX_NOTE, "Note");
        requireOpen(lockTicket(id, roomId));
        Instant now = clock.instant();
        updateMapper.insert(RepairUpdate.builder().roomId(roomId).repairId(id).actorId(CurrentUser.id())
                .note(text).createdAt(now).build());
        ticketMapper.touch(id, roomId, now);
        return detail(id);
    }

    @Override
    @Transactional
    public RepairDetailVO setAssignee(long id, RepairAssigneeDTO dto) {
        long roomId = RoomContext.roomId();
        if (dto == null) {
            throw new AppException(ErrorCode.VALIDATION, "Request is malformed");
        }
        String name = optional(dto.name(), MAX_ASSIGNEE, "Name");
        String phone = optional(dto.phone(), MAX_ASSIGNEE, "Phone");
        requireOpen(lockTicket(id, roomId));
        ticketMapper.updateAssignee(id, roomId, name, phone, clock.instant());
        return detail(id);
    }

    @Override
    @Transactional
    public RepairDetailVO addPhoto(long id, Long attachmentId) {
        long roomId = RoomContext.roomId();
        if (attachmentId == null) {
            throw new AppException(ErrorCode.VALIDATION, "attachmentId is required");
        }
        // Q9: the count is read after the ticket row is locked, so two adds cannot both take the last slot.
        requireOpen(lockTicket(id, roomId));
        if (photoMapper.countByRepair(id) >= RepairRules.MAX_PHOTOS) {
            throw new AppException(ErrorCode.VALIDATION, "A ticket can have at most " + RepairRules.MAX_PHOTOS + " photos");
        }
        requirePhoto(attachmentId, roomId);
        if (photoMapper.findAttachmentsByRepair(id).stream().anyMatch(a -> a.getId().equals(attachmentId))) {
            throw new AppException(ErrorCode.VALIDATION, "Photos must be distinct");
        }
        Instant now = clock.instant();
        photoMapper.insert(RepairPhoto.builder().repairId(id).attachmentId(attachmentId).createdAt(now).build());
        ticketMapper.touch(id, roomId, now);
        return detail(id);
    }

    private RepairTicket lockTicket(long id, long roomId) {
        RepairTicket ticket = ticketMapper.lockInRoom(id, roomId);
        if (ticket == null) {
            throw new AppException(ErrorCode.NOT_FOUND);
        }
        return ticket;
    }

    /** Q8: a closed ticket is read-only. */
    private static void requireOpen(RepairTicket ticket) {
        if (!RepairRules.isOpen(ticket.getStatus())) {
            throw new AppException(ErrorCode.INVALID_STATE);
        }
    }

    /** Trimmed; empty or null becomes null; longer than max is rejected. */
    private static String optional(String value, int max, String label) {
        String s = value == null ? "" : value.strip();
        if (s.length() > max) {
            throw new AppException(ErrorCode.VALIDATION, label + " must be at most " + max + " characters");
        }
        return s.isEmpty() ? null : s;
    }

    private static String optionalNote(String value) {
        return optional(value, MAX_NOTE, "Note");
    }

    @Override
    @Transactional(readOnly = true)
    public RepairDetailVO detail(long id) {
        RepairTicket ticket = ticketMapper.findInRoom(id, RoomContext.roomId());
        if (ticket == null) {
            throw new AppException(ErrorCode.NOT_FOUND);
        }
        List<AttachmentVO> photos = photoMapper.findAttachmentsByRepair(id).stream()
                .map(a -> new AttachmentVO(a.getId(), a.getFileName(), a.getContentType(), a.getSize())).toList();
        List<RepairUpdateVO> updates = updateMapper.findByRepair(id).stream()
                .map(u -> new RepairUpdateVO(u.getId(), u.getActorName(), u.getFromStatus(), u.getToStatus(),
                        u.getNote(), u.getCreatedAt())).toList();
        List<LinkedExpenseVO> linked = linkedExpenses(ticket);
        User reporter = userMapper.findById(ticket.getReporterId());
        return new RepairDetailVO(ticket.getId(), ticket.getCode(), ticket.getTitle(), ticket.getLocation(),
                ticket.getDescription(), ticket.getStatus(),
                new PersonVO(ticket.getReporterId(), reporter == null ? "" : reporter.getName()),
                ticket.getAssigneeName(), ticket.getAssigneePhone(), ticket.getCreatedAt(), ticket.getUpdatedAt(),
                ticket.getClosedAt(), photos, updates, linked,
                RepairRules.permissions(ticket, isReviewer(ticket), photos.size(), !linked.isEmpty()));
    }

    @Override
    @Transactional(readOnly = true)
    public RepairBoardVO board() {
        long roomId = RoomContext.roomId();
        List<RepairCardVO> open = ticketMapper.findOpenCards(roomId).stream().map(RepairServiceImpl::toCard).toList();
        List<RepairCardVO> done = ticketMapper.findDoneCards(roomId, BOARD_DONE).stream()
                .map(RepairServiceImpl::toCard).toList();
        RepairUpdate note = updateMapper.findLatestNote(roomId);
        RepairBoardVO.LatestNote latest = note == null ? null : new RepairBoardVO.LatestNote(note.getRepairId(),
                note.getRepairTitle(), note.getActorName(), note.getNote(), note.getCreatedAt());
        return new RepairBoardVO(open, done, latest);
    }

    @Override
    @Transactional(readOnly = true)
    public PageResult<RepairCardVO> closed(Integer page, Integer pageSize) {
        PageParams paging = PageParams.of(page, pageSize);
        Page<RepairTicket> rows;
        try (Page<RepairTicket> started = PageHelper.startPage(paging.page(), paging.pageSize())) {
            rows = (Page<RepairTicket>) ticketMapper.findClosedCards(RoomContext.roomId());
        }
        return new PageResult<>(rows.getTotal(), rows.stream().map(RepairServiceImpl::toCard).toList());
    }

    private List<LinkedExpenseVO> linkedExpenses(RepairTicket ticket) {
        List<Expense> expenses = expenseMapper.findActiveByRepair(ticket.getRoomId(), ticket.getId());
        if (expenses.isEmpty()) {
            return List.of();
        }
        Map<Long, List<ExpenseShare>> shares = ledgerMapper
                .findCurrentShares(expenses.stream().map(Expense::getId).toList()).stream()
                .collect(Collectors.groupingBy(ExpenseShare::getExpenseId));
        return expenses.stream().map(e -> {
            List<ExpenseShare> current = shares.getOrDefault(e.getId(), List.of());
            return new LinkedExpenseVO(e.getId(), e.getCode(), e.getTitle(), e.getTotalAmount(),
                    ExpenseStates.settledCount(current), current.size(),
                    ExpenseStates.paymentState(current, e.getPayerId()));
        }).toList();
    }

    private static RepairCardVO toCard(RepairTicket t) {
        return new RepairCardVO(t.getId(), t.getCode(), t.getTitle(), t.getLocation(), t.getStatus(),
                t.getReporterName(), t.getAssigneeName(), t.getCreatedAt(), t.getUpdatedAt(), t.getClosedAt(),
                Boolean.TRUE.equals(t.getHasLinkedCost()));
    }

    /** Q9: in this room, and a JPG or PNG. */
    private void requirePhoto(long attachmentId, long roomId) {
        Attachment a = attachmentService.requireInRoom(attachmentId, roomId);
        if (!PHOTO_TYPES.contains(a.getContentType())) {
            throw new AppException(ErrorCode.FILE_TYPE_NOT_ALLOWED, "Photos must be JPG or PNG");
        }
    }

    /** Q1: trimmed and 1..max characters. */
    private static String text(String value, int max, String label) {
        String s = value == null ? "" : value.strip();
        if (s.isEmpty() || s.length() > max) {
            throw new AppException(ErrorCode.VALIDATION, label + " must be 1 to " + max + " characters");
        }
        return s;
    }

    private void insertWithRetry(RepairTicket ticket) {
        try {
            ticketMapper.insert(ticket);
        } catch (DuplicateKeyException first) {
            ticket.setCode(codeGenerator.next(ticket.getRoomId(), roomService.today()));
            try {
                ticketMapper.insert(ticket);
            } catch (DuplicateKeyException second) {
                throw new IllegalStateException("Could not allocate a repair code", second);
            }
        }
    }
}
