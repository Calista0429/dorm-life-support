package com.tongshe.service.impl;

import com.tongshe.mapper.ExpenseEventMapper;
import com.tongshe.pojo.entity.ExpenseEvent;
import com.tongshe.pojo.enums.EventType;
import com.tongshe.web.CurrentUser;
import com.tongshe.web.RoomContext;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

import java.time.Clock;
import java.util.Map;

/** Appends to the expense's event log. The actor is the current user, the room is the current room. */
@Component
public class ExpenseEventRecorder {

    private final ExpenseEventMapper mapper;
    private final ObjectMapper json;
    private final Clock clock;

    public ExpenseEventRecorder(ExpenseEventMapper mapper, ObjectMapper json, Clock clock) {
        this.mapper = mapper;
        this.json = json;
        this.clock = clock;
    }

    public void record(long expenseId, EventType type, Map<String, Object> payload) {
        mapper.insert(ExpenseEvent.builder()
                .roomId(RoomContext.roomId())
                .expenseId(expenseId)
                .actorId(CurrentUser.id())
                .type(type)
                .payload(json.writeValueAsString(payload == null ? Map.of() : payload))
                .createdAt(clock.instant())
                .build());
    }
}
