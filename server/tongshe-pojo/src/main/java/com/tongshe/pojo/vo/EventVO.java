package com.tongshe.pojo.vo;

import com.tongshe.pojo.enums.EventType;

import java.time.Instant;
import java.util.Map;

public record EventVO(long id, EventType type, String actorName, Map<String, Object> payload, Instant createdAt) {
}
