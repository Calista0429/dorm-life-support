package com.tongshe.mapper;

import com.tongshe.pojo.entity.RepairTicket;
import com.tongshe.pojo.enums.RepairStatus;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.Instant;
import java.util.List;

@Mapper
public interface RepairTicketMapper {
    void insert(RepairTicket ticket);

    RepairTicket findInRoom(@Param("id") long id, @Param("roomId") long roomId);

    /** The ticket row locked FOR UPDATE, scoped to the room; null if absent. */
    RepairTicket lockInRoom(@Param("id") long id, @Param("roomId") long roomId);

    /** Q7: moves the ticket only if it is still in {@code expected}; returns the rows changed (0 means it moved). */
    int transition(@Param("id") long id, @Param("roomId") long roomId, @Param("expected") RepairStatus expected,
                   @Param("to") RepairStatus to, @Param("updatedAt") Instant updatedAt,
                   @Param("closedAt") Instant closedAt);

    /** Bumps updated_at for a write that changes nothing else on the ticket (a note or a photo). */
    int touch(@Param("id") long id, @Param("roomId") long roomId, @Param("updatedAt") Instant updatedAt);

    /** Replaces the assignee (both null clears it) and bumps updated_at. */
    int updateAssignee(@Param("id") long id, @Param("roomId") long roomId, @Param("name") String name,
                       @Param("phone") String phone, @Param("updatedAt") Instant updatedAt);

    /** Highest sequence among the room's codes starting with {@code prefix}; a locking read, like the expense one. */
    int maxSequence(@Param("roomId") long roomId, @Param("prefix") String prefix);

    /** Board cards for tickets that are neither DONE nor CANCELLED, most recently updated first. */
    List<RepairTicket> findOpenCards(@Param("roomId") long roomId);

    /** Board cards for the most recently closed DONE tickets. */
    List<RepairTicket> findDoneCards(@Param("roomId") long roomId, @Param("limit") int limit);

    /** DONE and CANCELLED cards, newest closed first. Meant to be paged with PageHelper. */
    List<RepairTicket> findClosedCards(@Param("roomId") long roomId);

    /**
     * Q13 REVIEW to-dos: REVIEW tickets whose reporter is {@code userId}, or (when {@code isAdmin}) whose reporter is
     * no longer an ACTIVE member. Newest updated first, at most {@code limit}.
     */
    List<RepairTicket> findReviewTasks(@Param("roomId") long roomId, @Param("userId") long userId,
                                       @Param("isAdmin") boolean isAdmin, @Param("limit") int limit);

    /** Q13 FOLLOW to-dos: the user's own SUBMITTED, ACCEPTED and IN_PROGRESS tickets, newest updated first. */
    List<RepairTicket> findFollowTasks(@Param("roomId") long roomId, @Param("userId") long userId,
                                       @Param("limit") int limit);
}
