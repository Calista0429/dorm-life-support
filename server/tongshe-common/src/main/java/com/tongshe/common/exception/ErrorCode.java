package com.tongshe.common.exception;

import org.springframework.http.HttpStatus;

/**
 * Every business error the API can return. The name travels to the client as {@code errorCode}, the status becomes
 * the HTTP status of the response.
 */
public enum ErrorCode {

    VALIDATION(HttpStatus.BAD_REQUEST, "Some fields are invalid"),
    INVALID_AMOUNT(HttpStatus.BAD_REQUEST, "Enter an amount between 0.01 and 999999.99"),
    SHARE_SUM_MISMATCH(HttpStatus.BAD_REQUEST, "Shares do not add up to the total"),
    SHARE_TOO_SMALL(HttpStatus.BAD_REQUEST, "Every share must be at least 0.01"),
    ITEM_SUM_MISMATCH(HttpStatus.BAD_REQUEST, "Items do not add up to the total"),
    FILE_TOO_LARGE(HttpStatus.BAD_REQUEST, "File is larger than 10 MB"),
    FILE_TYPE_NOT_ALLOWED(HttpStatus.BAD_REQUEST, "Only JPG, PNG or PDF files are allowed"),
    INVITE_INVALID(HttpStatus.BAD_REQUEST, "This invite code is invalid or has expired"),
    IDEMPOTENCY_KEY_REQUIRED(HttpStatus.BAD_REQUEST, "Idempotency-Key header is required"),
    LOGIN_FAILED(HttpStatus.UNAUTHORIZED, "Account or password is incorrect"),
    UNAUTHORIZED(HttpStatus.UNAUTHORIZED, "Please sign in again"),
    FORBIDDEN_ROOM(HttpStatus.FORBIDDEN, "You are not a member of this room"),
    FORBIDDEN_ACTION(HttpStatus.FORBIDDEN, "You are not allowed to do this"),
    PASSWORD_CHANGE_REQUIRED(HttpStatus.FORBIDDEN, "Set a new password to continue"),
    NOT_FOUND(HttpStatus.NOT_FOUND, "Not found"),
    ACCOUNT_TAKEN(HttpStatus.CONFLICT, "This account is already taken"),
    ALREADY_MEMBER(HttpStatus.CONFLICT, "You are already a member of this room"),
    VERSION_CONFLICT(HttpStatus.CONFLICT, "Expense updated"),
    EXPENSE_LOCKED(HttpStatus.CONFLICT, "This expense has a payment in progress and can no longer be changed"),
    INVALID_STATE(HttpStatus.CONFLICT, "This action is not available in the current state"),
    MEMBER_NOT_SETTLED(HttpStatus.CONFLICT, "Settle the open expenses first"),
    REPAIR_UPDATED(HttpStatus.CONFLICT, "This ticket was just updated"),
    IDEMPOTENCY_KEY_REUSED(HttpStatus.UNPROCESSABLE_ENTITY, "Idempotency-Key was already used for a different request"),
    INTERNAL(HttpStatus.INTERNAL_SERVER_ERROR, "Something went wrong. Please try again");

    private final HttpStatus status;
    private final String defaultMessage;

    ErrorCode(HttpStatus status, String defaultMessage) {
        this.status = status;
        this.defaultMessage = defaultMessage;
    }

    public HttpStatus status() {
        return status;
    }

    public String defaultMessage() {
        return defaultMessage;
    }
}
