package com.tongshe.service;

import com.tongshe.pojo.enums.Role;
import com.tongshe.pojo.vo.RoomVO;

import java.time.LocalDate;
import java.time.YearMonth;

/** Operations on the room of the current request (see {@code RoomContext}). */
public interface RoomService {

    RoomVO view();

    /** The room as seen by someone holding {@code role}, for when the caller's role changed in this request. */
    RoomVO viewAs(Role role);

    /** Today's date in the room's time zone. */
    LocalDate today();

    /** The current month in the room's time zone. */
    YearMonth currentMonth();
}
