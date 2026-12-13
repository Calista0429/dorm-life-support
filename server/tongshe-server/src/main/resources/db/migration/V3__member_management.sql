ALTER TABLE `user` ADD COLUMN token_version INT NOT NULL DEFAULT 0,
                   ADD COLUMN must_change_password TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE room_member ADD COLUMN left_at DATETIME(3) NULL;
