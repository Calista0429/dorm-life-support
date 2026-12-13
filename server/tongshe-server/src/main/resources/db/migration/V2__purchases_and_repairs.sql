CREATE TABLE expense_item (
    id         BIGINT        NOT NULL AUTO_INCREMENT,
    expense_id BIGINT        NOT NULL,
    name       VARCHAR(40)   NOT NULL,
    quantity   VARCHAR(20)   NULL,
    amount     DECIMAL(10,2) NOT NULL,
    PRIMARY KEY (id),
    KEY idx_expense_item_expense (expense_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE repair_ticket (
    id             BIGINT       NOT NULL AUTO_INCREMENT,
    room_id        BIGINT       NOT NULL,
    code           VARCHAR(16)  NOT NULL,
    title          VARCHAR(40)  NOT NULL,
    location       VARCHAR(40)  NOT NULL,
    description    VARCHAR(500) NOT NULL,
    status         VARCHAR(12)  NOT NULL,
    reporter_id    BIGINT       NOT NULL,
    assignee_name  VARCHAR(20)  NULL,
    assignee_phone VARCHAR(20)  NULL,
    created_at     DATETIME(3)  NOT NULL,
    updated_at     DATETIME(3)  NOT NULL,
    closed_at      DATETIME(3)  NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_repair_room_code (room_id, code),
    KEY idx_repair_room_status (room_id, status)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE repair_photo (
    id            BIGINT      NOT NULL AUTO_INCREMENT,
    repair_id     BIGINT      NOT NULL,
    attachment_id BIGINT      NOT NULL,
    created_at    DATETIME(3) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_repair_photo (repair_id, attachment_id)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

CREATE TABLE repair_update (
    id          BIGINT       NOT NULL AUTO_INCREMENT,
    room_id     BIGINT       NOT NULL,
    repair_id   BIGINT       NOT NULL,
    actor_id    BIGINT       NOT NULL,
    from_status VARCHAR(12)  NULL,
    to_status   VARCHAR(12)  NULL,
    note        VARCHAR(200) NULL,
    created_at  DATETIME(3)  NOT NULL,
    PRIMARY KEY (id),
    KEY idx_repair_update_repair (repair_id),
    KEY idx_repair_update_room_created (room_id, created_at)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

ALTER TABLE expense ADD COLUMN repair_id BIGINT NULL, ADD KEY idx_expense_repair (repair_id);

CREATE INDEX idx_payment_expense ON payment (expense_id);
CREATE INDEX idx_payment_share ON payment (share_id);
CREATE INDEX idx_expense_event_expense ON expense_event (expense_id);
