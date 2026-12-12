package com.tongshe.pojo.dto;

import jakarta.validation.constraints.NotBlank;

public record LoginDTO(@NotBlank String account, @NotBlank String password) {
}
