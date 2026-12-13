package com.tongshe.service.impl;

import com.tongshe.mapper.RepairTicketMapper;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/** Q2: {@code R-yyyyMM-NNN}, the next number after the highest one in that room and month. */
@Component
public class RepairCodeGenerator {

    private static final DateTimeFormatter MONTH = DateTimeFormatter.ofPattern("yyyyMM");

    private final RepairTicketMapper mapper;

    public RepairCodeGenerator(RepairTicketMapper mapper) {
        this.mapper = mapper;
    }

    /** Must run in a transaction that already holds the room's row lock, as {@link ExpenseCodeGenerator} must. */
    public String next(long roomId, LocalDate today) {
        String prefix = "R-" + MONTH.format(today) + "-";
        int max = mapper.maxSequence(roomId, prefix);
        return prefix + String.format(Locale.ROOT, "%03d", max + 1);
    }
}
