package com.tongshe.service.impl;

import com.tongshe.config.TongsheProperties;
import com.tongshe.mapper.RoomMapper;
import com.tongshe.mapper.RoomMemberMapper;
import com.tongshe.mapper.UserMapper;
import com.tongshe.pojo.entity.Room;
import com.tongshe.pojo.entity.RoomMember;
import com.tongshe.pojo.entity.User;
import com.tongshe.pojo.enums.MemberStatus;
import com.tongshe.pojo.enums.Role;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Locale;
import java.util.regex.Pattern;

/** R16: on first run (empty user table) creates the admin, their room and the membership from configuration. */
@Slf4j
@Component
public class BootstrapRunner implements ApplicationRunner {

    private final TongsheProperties properties;
    private final UserMapper userMapper;
    private final RoomMapper roomMapper;
    private final RoomMemberMapper roomMemberMapper;
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;

    public BootstrapRunner(TongsheProperties properties, UserMapper userMapper, RoomMapper roomMapper,
                           RoomMemberMapper roomMemberMapper, PasswordEncoder passwordEncoder, Clock clock) {
        this.properties = properties;
        this.userMapper = userMapper;
        this.roomMapper = roomMapper;
        this.roomMemberMapper = roomMemberMapper;
        this.passwordEncoder = passwordEncoder;
        this.clock = clock;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        TongsheProperties.Bootstrap cfg = properties.getBootstrap();
        if (!cfg.isEnabled() || userMapper.count() > 0) {
            return;
        }
        String adminName = required(cfg.getAdminName(), "admin-name").trim();
        String adminAccount = required(cfg.getAdminAccount(), "admin-account").trim();
        String adminPassword = required(cfg.getAdminPassword(), "admin-password");
        String apartment = required(cfg.getApartment(), "apartment").trim();
        String building = required(cfg.getBuilding(), "building").trim();
        String roomNo = required(cfg.getRoomNo(), "room-no").trim();
        String timezone = required(cfg.getTimezone(), "timezone").trim();
        validate(adminName, adminAccount, adminPassword, apartment, building, roomNo);
        ZoneId.of(timezone); // fail startup on an unknown zone instead of at the first date calculation

        Instant now = clock.instant();
        User admin = User.builder().name(adminName).account(adminAccount)
                .passwordHash(passwordEncoder.encode(adminPassword)).createdAt(now).build();
        userMapper.insert(admin);
        Room room = Room.builder().apartment(apartment).building(building).roomNo(roomNo)
                .timezone(timezone).createdAt(now).build();
        roomMapper.insert(room);
        roomMemberMapper.insert(RoomMember.builder().roomId(room.getId()).userId(admin.getId())
                .role(Role.ADMIN).status(MemberStatus.ACTIVE).joinedAt(now).build());
        log.info("Bootstrapped admin '{}' and room {} {} {}", adminAccount, apartment, building, roomNo);
    }

    private static final Pattern ACCOUNT = Pattern.compile("[A-Za-z0-9]{3,32}");

    /** Applies the same limits as registration (R15) and the column widths; never echoes the password. */
    private static void validate(String name, String account, String password, String apartment, String building,
                                 String roomNo) {
        if (name.length() > 20) {
            throw invalid("admin-name", "must be 1-20 characters");
        }
        if (!ACCOUNT.matcher(account).matches()) {
            throw invalid("admin-account", "must be 3-32 letters or digits");
        }
        if (!PasswordPolicy.lengthOk(password)) {
            throw invalid("admin-password", "must be 8-64 characters");
        }
        if (PasswordPolicy.tooManyBytes(password)) {
            throw invalid("admin-password", "is too long (at most 72 bytes in UTF-8)");
        }
        if (apartment.length() > 40) {
            throw invalid("apartment", "must be at most 40 characters");
        }
        if (building.length() > 20) {
            throw invalid("building", "must be at most 20 characters");
        }
        if (roomNo.length() > 20) {
            throw invalid("room-no", "must be at most 20 characters");
        }
    }

    private static IllegalStateException invalid(String property, String problem) {
        String env = "TONGSHE_BOOTSTRAP_" + property.toUpperCase(Locale.ROOT).replace('-', '_');
        return new IllegalStateException("tongshe.bootstrap." + property + " (" + env + ") " + problem);
    }

    private static String required(String value, String property) {
        if (value == null || value.isBlank()) {
            throw new IllegalStateException("tongshe.bootstrap." + property + " is required");
        }
        return value;
    }
}
