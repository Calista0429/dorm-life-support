package com.tongshe.web;

import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import com.tongshe.mapper.RoomMapper;
import com.tongshe.mapper.RoomMemberMapper;
import com.tongshe.pojo.entity.Room;
import com.tongshe.pojo.entity.RoomMember;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.HandlerMapping;

import java.time.ZoneId;
import java.util.Map;

/**
 * Guards {@code /api/rooms/{roomId}/**}: only an ACTIVE member gets through, everyone else (including a member who left
 * but still holds a valid token) gets 403 {@code FORBIDDEN_ROOM}. Runs after {@link AuthInterceptor}.
 */
@Component
public class RoomAccessInterceptor implements HandlerInterceptor {

    private final RoomMemberMapper roomMemberMapper;
    private final RoomMapper roomMapper;

    public RoomAccessInterceptor(RoomMemberMapper roomMemberMapper, RoomMapper roomMapper) {
        this.roomMemberMapper = roomMemberMapper;
        this.roomMapper = roomMapper;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }
        long roomId = roomIdOf(request);
        long userId = CurrentUser.id();
        RoomMember member = roomMemberMapper.findActive(roomId, userId);
        if (member == null) {
            throw new AppException(ErrorCode.FORBIDDEN_ROOM);
        }
        Room room = roomMapper.findById(roomId);
        if (room == null) {
            throw new AppException(ErrorCode.FORBIDDEN_ROOM);
        }
        RoomContext.set(roomId, member.getRole(), ZoneId.of(room.getTimezone()));
        return true;
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex) {
        RoomContext.clear();
    }

    @SuppressWarnings("unchecked")
    private static long roomIdOf(HttpServletRequest request) {
        Map<String, String> variables =
                (Map<String, String>) request.getAttribute(HandlerMapping.URI_TEMPLATE_VARIABLES_ATTRIBUTE);
        String raw = variables == null ? null : variables.get("roomId");
        try {
            return Long.parseLong(raw);
        } catch (NumberFormatException e) {
            throw new AppException(ErrorCode.NOT_FOUND);
        }
    }
}
