package com.tongshe.storage;

import com.tongshe.pojo.enums.Role;
import com.tongshe.support.DbCleaner;
import com.tongshe.support.Fixtures;
import com.tongshe.support.IntegrationTest;
import com.tongshe.support.MutableClock;
import com.tongshe.support.TestContainers;
import com.tongshe.controller.LocalFilesController;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Real {@code local-storage} profile: LocalDiskObjectStorage and LocalFilesController, no in-memory fake. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles({"test", "local-storage"})
@Import({IntegrationTest.MutableClockConfig.class, Fixtures.class})
class LocalStorageProfileTest implements TestContainers {

    static final byte[] PNG = {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 9, 8, 7};

    @TempDir
    static Path localDir;

    @DynamicPropertySource
    static void storageDir(DynamicPropertyRegistry registry) {
        registry.add("tongshe.storage.local-dir", () -> localDir.toString());
    }

    @Autowired MockMvc mvc;
    @Autowired MutableClock clock;
    @Autowired JdbcTemplate jdbc;
    @Autowired Fixtures fx;
    @Autowired ApplicationContext context;

    @BeforeEach
    void reset() {
        DbCleaner.truncateAll(jdbc);
        clock.setInstant(IntegrationTest.DEFAULT_NOW);
    }

    @Test
    void uploadThenFollowLocalLink_servesBytes_andRejectsExpiredOrTampered() throws Exception {
        assertThat(context.getBeansOfType(LocalDiskObjectStorage.class)).hasSize(1);
        assertThat(context.getBeansOfType(LocalFilesController.class)).hasSize(1);
        assertThat(context.getBeansOfType(S3ObjectStorage.class)).isEmpty();

        long room = fx.room();
        long user = fx.user("Lin", "lin");
        fx.member(room, user, Role.MEMBER);
        String auth = "Bearer " + fx.tokenFor(user);

        mvc.perform(multipart("/api/rooms/" + room + "/attachments")
                        .file(new MockMultipartFile("file", "r.png", "image/png", PNG))
                        .header("Authorization", auth))
                .andExpect(status().isOk());
        long id = jdbc.queryForObject("SELECT id FROM attachment", Long.class);
        String key = jdbc.queryForObject("SELECT object_key FROM attachment", String.class);
        assertThat(Files.readAllBytes(localDir.resolve(key))).isEqualTo(PNG);

        String body = mvc.perform(get("/api/rooms/" + room + "/attachments/" + id).header("Authorization", auth))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String url = com.jayway.jsonpath.JsonPath.read(body, "$.data.url");
        assertThat(url).startsWith("/local-files/" + key + "?exp=");

        mvc.perform(get(url))
                .andExpect(status().isOk())
                .andExpect(content().contentType("image/png"))
                .andExpect(content().bytes(PNG));

        int at = url.indexOf("sig=") + 4;
        String tampered = url.substring(0, at) + (url.charAt(at) == 'a' ? 'b' : 'a') + url.substring(at + 1);
        mvc.perform(get(tampered)).andExpect(status().isNotFound());

        clock.setInstant(clock.instant().plus(Duration.ofMinutes(11)));
        mvc.perform(get(url)).andExpect(status().isNotFound());
    }
}
