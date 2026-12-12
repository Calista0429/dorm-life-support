package com.tongshe.service.impl;

import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import com.tongshe.mapper.AttachmentMapper;
import com.tongshe.pojo.entity.Attachment;
import com.tongshe.pojo.vo.AttachmentLinkVO;
import com.tongshe.pojo.vo.AttachmentVO;
import com.tongshe.service.AttachmentService;
import com.tongshe.storage.ObjectStorage;
import com.tongshe.web.CurrentUser;
import com.tongshe.web.RoomContext;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZonedDateTime;
import java.util.UUID;

@Service
public class AttachmentServiceImpl implements AttachmentService {

    static final long MAX_BYTES = 10_485_760L;
    static final Duration LINK_TTL = Duration.ofMinutes(10);
    static final int MAX_NAME_LENGTH = 200;

    private final AttachmentMapper mapper;
    private final ObjectStorage storage;
    private final Clock clock;

    public AttachmentServiceImpl(AttachmentMapper mapper, ObjectStorage storage, Clock clock) {
        this.mapper = mapper;
        this.storage = storage;
        this.clock = clock;
    }

    @Override
    public AttachmentVO upload(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new AppException(ErrorCode.VALIDATION, "Choose a file to upload");
        }
        if (file.getSize() > MAX_BYTES) {
            throw new AppException(ErrorCode.FILE_TOO_LARGE);
        }
        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        FileKind kind = FileKind.detect(bytes);
        if (kind == null) {
            throw new AppException(ErrorCode.FILE_TYPE_NOT_ALLOWED);
        }

        Instant now = clock.instant();
        long roomId = RoomContext.roomId();
        int year = ZonedDateTime.ofInstant(now, RoomContext.timezone()).getYear();
        String key = "rooms/" + roomId + "/" + year + "/" + UUID.randomUUID() + "." + kind.ext;
        storage.put(key, bytes, kind.contentType);

        Attachment attachment = Attachment.builder()
                .roomId(roomId)
                .objectKey(key)
                .fileName(cleanName(file.getOriginalFilename(), kind.ext))
                .contentType(kind.contentType)
                .size((long) bytes.length)
                .uploadedBy(CurrentUser.id())
                .createdAt(now)
                .build();
        mapper.insert(attachment);
        return new AttachmentVO(attachment.getId(), attachment.getFileName(), attachment.getContentType(),
                attachment.getSize());
    }

    @Override
    public AttachmentLinkVO view(long attachmentId) {
        Attachment a = requireInRoom(attachmentId, RoomContext.roomId());
        Instant expiresAt = clock.instant().plus(LINK_TTL);
        String url = storage.presignGet(a.getObjectKey(), LINK_TTL, a.getFileName()).toString();
        return new AttachmentLinkVO(a.getId(), a.getFileName(), a.getContentType(), a.getSize(), url, expiresAt);
    }

    @Override
    public Attachment requireInRoom(long attachmentId, long roomId) {
        Attachment a = mapper.findInRoom(attachmentId, roomId);
        if (a == null) {
            throw new AppException(ErrorCode.NOT_FOUND);
        }
        return a;
    }

    /** Last path component only, at most 200 characters; a generic name when nothing usable is left. */
    static String cleanName(String original, String ext) {
        String name = original == null ? "" : original;
        name = name.substring(Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\')) + 1).strip();
        if (name.isEmpty()) {
            name = "attachment." + ext;
        }
        return name.length() > MAX_NAME_LENGTH ? name.substring(0, MAX_NAME_LENGTH) : name;
    }

    private enum FileKind {
        PNG("png", "image/png", 0x89, 0x50, 0x4E, 0x47),
        JPEG("jpg", "image/jpeg", 0xFF, 0xD8, 0xFF),
        PDF("pdf", "application/pdf", 0x25, 0x50, 0x44, 0x46);

        final String ext;
        final String contentType;
        final int[] magic;

        FileKind(String ext, String contentType, int... magic) {
            this.ext = ext;
            this.contentType = contentType;
            this.magic = magic;
        }

        static FileKind detect(byte[] bytes) {
            for (FileKind kind : values()) {
                if (kind.matches(bytes)) {
                    return kind;
                }
            }
            return null;
        }

        private boolean matches(byte[] bytes) {
            if (bytes.length < magic.length) {
                return false;
            }
            for (int i = 0; i < magic.length; i++) {
                if ((bytes[i] & 0xFF) != magic[i]) {
                    return false;
                }
            }
            return true;
        }
    }
}
