package com.tongshe.pojo.dto;

/** {@code currentPassword} is required unless the account is in a forced password change. */
public record PasswordChangeDTO(String currentPassword, String newPassword) {
}
