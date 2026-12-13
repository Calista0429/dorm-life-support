package com.tongshe.service.impl;

import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import com.tongshe.mapper.RoomMapper;
import com.tongshe.mapper.RoomMemberMapper;
import com.tongshe.pojo.entity.Room;
import com.tongshe.pojo.enums.Role;
import com.tongshe.pojo.vo.RoomVO;
import com.tongshe.service.RoomService;
import com.tongshe.web.RoomContext;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;

@Service
public class RoomServiceImpl implements RoomService {

    private final RoomMapper roomMapper;
    private final RoomMemberMapper roomMemberMapper;
    private final Clock clock;

    public RoomServiceImpl(RoomMapper roomMapper, RoomMemberMapper roomMemberMapper, Clock clock) {
        this.roomMapper = roomMapper;
        this.roomMemberMapper = roomMemberMapper;
        this.clock = clock;
    }

    @Override
    public RoomVO view() {
        return viewAs(RoomContext.role());
    }

    @Override
    public RoomVO viewAs(Role role) {
        long roomId = RoomContext.roomId();
        Room room = roomMapper.findById(roomId);
        if (room == null) {
            throw new AppException(ErrorCode.NOT_FOUND);
        }
        return new RoomVO(room.getId(), room.getApartment(), room.getBuilding(), room.getRoomNo(), room.getTimezone(),
                role, roomMemberMapper.findActiveMembers(roomId));
    }

    @Override
    public LocalDate today() {
        return LocalDate.now(clock.withZone(RoomContext.timezone()));
    }

    @Override
    public YearMonth currentMonth() {
        return YearMonth.from(today());
    }
}
