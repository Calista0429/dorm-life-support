package com.tongshe.service;

import com.tongshe.common.result.PageResult;
import com.tongshe.pojo.vo.PurchaseCardVO;

/** Read side of purchases (ACTIVE expenses with items) for the current room. */
public interface PurchaseService {

    /** Throws VALIDATION for page &lt; 1 or pageSize outside 1..50; null means page 1, pageSize 10. */
    PageResult<PurchaseCardVO> list(Integer page, Integer pageSize);
}
