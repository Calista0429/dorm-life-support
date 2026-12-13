package com.tongshe.room;

import com.tongshe.pojo.enums.Role;
import com.tongshe.support.DesignSample;
import com.tongshe.support.Fixtures;
import com.tongshe.support.IntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.ResultActions;

import java.util.List;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/** A room with an admin (A) and two members (B, C), plus drivers for the member-management endpoints. */
@Import({Fixtures.class, DesignSample.class})
abstract class MemberTestBase extends IntegrationTest {

    @Autowired
    Fixtures fx;
    @Autowired
    DesignSample ds;

    long room;
    long a;
    long b;
    long c;

    @BeforeEach
    void setUpRoom() {
        room = fx.room();
        a = fx.user("Alice", "alice");
        b = fx.user("Bob", "bob");
        c = fx.user("Cara", "cara");
        fx.member(room, a, Role.ADMIN);
        fx.member(room, b, Role.MEMBER);
        fx.member(room, c, Role.MEMBER);
        ds.room = room;
    }

    long expense(long creator, long payer, String amount, Long... participants) {
        return fx.expense(room, creator, payer, amount, List.of(participants));
    }

    ResultActions blockers(long caller, long target) throws Exception {
        return mvc.perform(get("/api/rooms/" + room + "/members/" + target + "/blockers")
                .header("Authorization", "Bearer " + fx.tokenFor(caller)));
    }

    ResultActions leave(long caller) throws Exception {
        return act(caller, "/leave");
    }

    ResultActions remove(long caller, long target) throws Exception {
        return act(caller, "/members/" + target + "/remove");
    }

    ResultActions makeAdmin(long caller, long target) throws Exception {
        return act(caller, "/members/" + target + "/make-admin");
    }

    private ResultActions act(long caller, String suffix) throws Exception {
        return mvc.perform(post("/api/rooms/" + room + suffix)
                .header("Authorization", "Bearer " + fx.tokenFor(caller)));
    }

    String memberStatus(long userId) {
        return jdbc.queryForObject("SELECT status FROM room_member WHERE room_id = ? AND user_id = ?", String.class,
                room, userId);
    }
}
