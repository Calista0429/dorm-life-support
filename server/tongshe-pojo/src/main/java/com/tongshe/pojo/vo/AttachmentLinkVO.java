package com.tongshe.pojo.vo;

import java.time.Instant;

/** An attachment plus a time-limited link to its bytes. */
public record AttachmentLinkVO(long id, String fileName, String contentType, long size, String url, Instant expiresAt) {
}
