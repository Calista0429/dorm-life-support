package com.tongshe.pojo.vo;

import java.math.BigDecimal;

public record ItemVO(long id, String name, String quantity, BigDecimal amount) {
}
