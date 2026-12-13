package com.tongshe.mapper;

import com.tongshe.pojo.entity.LedgerExpenseRow;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface PurchaseMapper {
    /** ACTIVE expenses of the room that have at least one item, newest first. Meant to be paged with PageHelper. */
    List<LedgerExpenseRow> findPurchases(@Param("roomId") long roomId);
}
