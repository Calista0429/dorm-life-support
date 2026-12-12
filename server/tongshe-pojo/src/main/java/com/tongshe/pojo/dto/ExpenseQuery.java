package com.tongshe.pojo.dto;

/**
 * Raw list-query parameters as sent by the client; the service validates them. {@code tab} is
 * {@code all|toConfirm|unsettled} (default all). {@code month} ({@code YYYY-MM}) only applies to {@code tab=all}.
 */
public record ExpenseQuery(String tab, String month, String q, Boolean includeVoid, Integer page, Integer pageSize) {
}
