package com.tongshe.web;

import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import com.tongshe.pojo.enums.Role;

import java.time.ZoneId;

/** The room, the caller's role in it and the room's time zone for the current request. Set by {@link RoomAccessInterceptor}. */
public final class RoomContext {

    private record State(long roomId, Role role, ZoneId timezone) {
    }

    private static final ThreadLocal<State> HOLDER = new ThreadLocal<>();

    private RoomContext() {
    }

    static void set(long roomId, Role role, ZoneId timezone) {
        HOLDER.set(new State(roomId, role, timezone));
    }

    static void clear() {
        HOLDER.remove();
    }

    public static long roomId() {
        return state().roomId();
    }

    public static Role role() {
        return state().role();
    }

    public static ZoneId timezone() {
        return state().timezone();
    }

    public static void requireAdmin() {
        if (role() != Role.ADMIN) {
            throw new AppException(ErrorCode.FORBIDDEN_ACTION);
        }
    }

    private static State state() {
        State state = HOLDER.get();
        if (state == null) {
            throw new IllegalStateException("No room context: not a /api/rooms/{roomId} request");
        }
        return state;
    }
}
