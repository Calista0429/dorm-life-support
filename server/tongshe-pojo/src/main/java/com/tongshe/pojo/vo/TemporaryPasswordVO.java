package com.tongshe.pojo.vo;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

/** The plain temporary password, shown once. Never stored or logged. */
@Data
@NoArgsConstructor
@AllArgsConstructor
public class TemporaryPasswordVO {
    private String temporaryPassword;
}
