package com.tongshe.service;

import com.tongshe.pojo.vo.RoomVO;

import java.time.LocalDate;
import java.time.YearMonth;

/** Operations on the room of the current request (see {@code RoomContext}). */
public interface RoomService {

    RoomVO view();

    /** Today's date in the room's time zone. */
    LocalDate today();

    /** The current month in the room's time zone. */
    YearMonth currentMonth();
}
