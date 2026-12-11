-- Tongshe phase 1 schema. Timestamps are UTC DATETIME(3); money is DECIMAL(10,2).

CREATE TABLE `user` (
    id            BIGINT       NOT NULL AUTO_INCREMENT,
    name          VARCHAR(20)  NOT NULL,
    account       VARCHAR(32)  NOT NULL,
    password_hash VARCHAR(100) NOT NULL,
    created_at    DATETIME(3)  NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_user_account (account)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE room (
    id         BIGINT      NOT NULL AUTO_INCREMENT,
    apartment  VARCHAR(40) NOT NULL,
    building   VARCHAR(20) NOT NULL,
    room_no    VARCHAR(20) NOT NULL,
    timezone   VARCHAR(40) NOT NULL,
    created_at DATETIME(3) NOT NULL,
    PRIMARY KEY (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE room_member (
    id        BIGINT      NOT NULL AUTO_INCREMENT,
    room_id   BIGINT      NOT NULL,
    user_id   BIGINT      NOT NULL,
    role      VARCHAR(10) NOT NULL,
    status    VARCHAR(10) NOT NULL,
    joined_at DATETIME(3) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_room_member_room_user (room_id, user_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE room_invite (
    id         BIGINT      NOT NULL AUTO_INCREMENT,
    room_id    BIGINT      NOT NULL,
    code       CHAR(6)     NOT NULL,
    expires_at DATETIME(3) NOT NULL,
    revoked    TINYINT     NOT NULL,
    created_by BIGINT      NOT NULL,
    created_at DATETIME(3) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_room_invite_code (code)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE expense (
    id            BIGINT        NOT NULL AUTO_INCREMENT,
    room_id       BIGINT        NOT NULL,
    code          VARCHAR(16)   NOT NULL,
    title         VARCHAR(40)   NOT NULL,
    category      VARCHAR(12)   NOT NULL,
    total_amount  DECIMAL(10,2) NOT NULL,
    payer_id      BIGINT        NOT NULL,
    occurred_on   DATE          NOT NULL,
    note          VARCHAR(200)  NULL,
    split_method  VARCHAR(8)    NOT NULL,
    attachment_id BIGINT        NULL,
    version       INT           NOT NULL,
    status        VARCHAR(8)    NOT NULL,
    void_reason   VARCHAR(200)  NULL,
    created_by    BIGINT        NOT NULL,
    created_at    DATETIME(3)   NOT NULL,
    updated_at    DATETIME(3)   NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_expense_room_code (room_id, code)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE expense_share (
    id              BIGINT        NOT NULL AUTO_INCREMENT,
    expense_id      BIGINT        NOT NULL,
    expense_version INT           NOT NULL,
    user_id         BIGINT        NOT NULL,
    amount          DECIMAL(10,2) NOT NULL,
    confirm_status  VARCHAR(10)   NOT NULL,
    payment_status  VARCHAR(16)   NOT NULL,
    PRIMARY KEY (id),
    KEY idx_expense_share_expense_version (expense_id, expense_version)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE payment (
    id            BIGINT        NOT NULL AUTO_INCREMENT,
    room_id       BIGINT        NOT NULL,
    expense_id    BIGINT        NOT NULL,
    share_id      BIGINT        NOT NULL,
    payer_user_id BIGINT        NOT NULL,
    payee_user_id BIGINT        NOT NULL,
    amount        DECIMAL(10,2) NOT NULL,
    paid_at       DATETIME(3)   NOT NULL,
    method        VARCHAR(8)    NOT NULL,
    attachment_id BIGINT        NULL,
    status        VARCHAR(16)   NOT NULL,
    reject_reason VARCHAR(200)  NULL,
    created_at    DATETIME(3)   NOT NULL,
    verified_at   DATETIME(3)   NULL,
    PRIMARY KEY (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE expense_event (
    id         BIGINT      NOT NULL AUTO_INCREMENT,
    room_id    BIGINT      NOT NULL,
    expense_id BIGINT      NOT NULL,
    actor_id   BIGINT      NOT NULL,
    type       VARCHAR(20) NOT NULL,
    payload    JSON        NOT NULL,
    created_at DATETIME(3) NOT NULL,
    PRIMARY KEY (id),
    KEY idx_expense_event_room_created (room_id, created_at)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE attachment (
    id           BIGINT       NOT NULL AUTO_INCREMENT,
    room_id      BIGINT       NOT NULL,
    object_key   VARCHAR(200) NOT NULL,
    file_name    VARCHAR(200) NOT NULL,
    content_type VARCHAR(50)  NOT NULL,
    size         BIGINT       NOT NULL,
    uploaded_by  BIGINT       NOT NULL,
    created_at   DATETIME(3)  NOT NULL,
    PRIMARY KEY (id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE idempotency_record (
    id            BIGINT      NOT NULL AUTO_INCREMENT,
    user_id       BIGINT      NOT NULL,
    idem_key      VARCHAR(64) NOT NULL,
    request_hash  CHAR(64)    NOT NULL,
    response_json MEDIUMTEXT  NOT NULL,
    created_at    DATETIME(3) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_idempotency_user_key (user_id, idem_key)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;
