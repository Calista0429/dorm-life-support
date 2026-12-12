package com.tongshe.service;

import com.tongshe.pojo.entity.Attachment;
import com.tongshe.pojo.vo.AttachmentLinkVO;
import com.tongshe.pojo.vo.AttachmentVO;
import org.springframework.web.multipart.MultipartFile;

public interface AttachmentService {

    /** Stores the file for the current room. The type is detected from the bytes, never from the client's claims. */
    AttachmentVO upload(MultipartFile file);

    /** The attachment of the current room with a 10-minute link. */
    AttachmentLinkVO view(long attachmentId);

    /** The attachment if it belongs to the room, otherwise NOT_FOUND. For expense and payment tasks. */
    Attachment requireInRoom(long attachmentId, long roomId);
}
