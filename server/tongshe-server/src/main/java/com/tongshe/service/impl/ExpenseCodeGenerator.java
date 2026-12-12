package com.tongshe.service.impl;

import com.tongshe.mapper.ExpenseMapper;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/** R12: {@code E-yyyyMM-NNN}, the next number after the highest one in that room and month. */
@Component
public class ExpenseCodeGenerator {

    private static final DateTimeFormatter MONTH = DateTimeFormatter.ofPattern("yyyyMM");

    private final ExpenseMapper expenseMapper;

    public ExpenseCodeGenerator(ExpenseMapper expenseMapper) {
        this.expenseMapper = expenseMapper;
    }

    /**
     * Must run in a transaction that already holds the room's row lock (see {@code ExpenseServiceImpl.create}):
     * the lock is what makes "read max, insert max + 1" race-free.
     */
    public String next(long roomId, LocalDate occurredOn) {
        String prefix = "E-" + MONTH.format(occurredOn) + "-";
        int max = expenseMapper.maxSequence(roomId, prefix);
        return prefix + String.format(Locale.ROOT, "%03d", max + 1);
    }
}
