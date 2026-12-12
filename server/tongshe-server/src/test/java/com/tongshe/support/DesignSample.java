package com.tongshe.support;

import com.jayway.jsonpath.JsonPath;
import com.tongshe.pojo.enums.Role;
import org.springframework.boot.test.context.TestComponent;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.ObjectMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * The design's December sample for a room, built through the real endpoints so every rule applies. Members are Lin Xiao
 * (the current user), Zhou Yu, Chen Yi and Xu Ning; every expense is EQUAL across all four. It leaves the clock at
 * {@link #NOW}. Also offers the small API drivers (create, confirm, pay, verify) the ledger tests use.
 */
@TestComponent
public class DesignSample {

    public static final Instant NOW = IntegrationTest.DEFAULT_NOW; // 2026-12-10 09:00 Shanghai

    private final MockMvc mvc;
    private final Fixtures fx;
    private final MutableClock clock;
    private final ObjectMapper json;

    public long room;
    public long lin;
    public long zhou;
    public long chen;
    public long xu;
    public long electricity;
    public long repairs;
    public long supplies;
    public long water;

    public DesignSample(MockMvc mvc, Fixtures fx, MutableClock clock, ObjectMapper json) {
        this.mvc = mvc;
        this.fx = fx;
        this.clock = clock;
        this.json = json;
    }

    public List<Long> everyone() {
        return List.of(lin, zhou, chen, xu);
    }

    /** Users and room only: Lin is ADMIN, the others MEMBER. */
    public DesignSample members() {
        room = fx.room();
        lin = fx.user("Lin Xiao", "lin");
        zhou = fx.user("Zhou Yu", "zhou");
        chen = fx.user("Chen Yi", "chen");
        xu = fx.user("Xu Ning", "xu");
        fx.member(room, lin, Role.ADMIN);
        fx.member(room, zhou, Role.MEMBER);
        fx.member(room, chen, Role.MEMBER);
        fx.member(room, xu, Role.MEMBER);
        return this;
    }

    /** Members plus the four December expenses. */
    public DesignSample build() {
        members();
        clock.setInstant(Instant.parse("2026-12-03T02:00:00Z"));
        electricity = create(zhou, zhou, "Electricity", "248.60", "UTILITIES", LocalDate.of(2026, 12, 3), everyone());
        clock.setInstant(Instant.parse("2026-12-03T03:00:00Z"));
        confirm(chen, electricity);

        clock.setInstant(Instant.parse("2026-12-05T02:00:00Z"));
        repairs = create(zhou, zhou, "Repairs", "800.00", "REPAIRS", LocalDate.of(2026, 12, 5), everyone());
        clock.setInstant(Instant.parse("2026-12-05T03:00:00Z"));
        confirm(chen, repairs);
        confirm(xu, repairs);

        clock.setInstant(Instant.parse("2026-12-07T02:00:00Z"));
        supplies = settledExpense(chen, "Supplies", "104.00", "SUPPLIES", LocalDate.of(2026, 12, 7));
        clock.setInstant(Instant.parse("2026-12-09T02:00:00Z"));
        water = settledExpense(xu, "Water", "96.00", "UTILITIES", LocalDate.of(2026, 12, 9));

        clock.setInstant(NOW);
        return this;
    }

    private long settledExpense(long payer, String title, String amount, String category, LocalDate on) {
        long id = create(payer, payer, title, amount, category, on, everyone());
        for (long user : everyone()) {
            if (user == payer) {
                continue;
            }
            confirm(user, id);
            long paymentId = pay(user, id);
            verify(payer, paymentId);
        }
        return id;
    }

    public long create(long creator, long payer, String title, String amount, String category, LocalDate on,
                       List<Long> participants) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("title", title);
        body.put("amount", amount);
        body.put("category", category);
        body.put("payerId", payer);
        body.put("occurredOn", on.toString());
        body.put("splitMethod", "EQUAL");
        body.put("participants", participants.stream().map(id -> Map.of("userId", id)).toList());
        return idOf(post(path(room, "/expenses"), creator, body));
    }

    public void confirm(long user, long expense) {
        call(post(path(room, "/expenses/" + expense + "/confirm"), user, Map.of("version", 1)));
    }

    public void dispute(long user, long expense) {
        call(post(path(room, "/expenses/" + expense + "/dispute"), user, Map.of("version", 1, "reason", "wrong amount")));
    }

    /** The user records a payment for their share (confirmed first); returns the payment id. */
    public long pay(long user, long expense) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("version", 1);
        body.put("paidAt", clock.instant().minusSeconds(600).toString());
        body.put("method", "WECHAT");
        body.put("acknowledged", true);
        return idOf(post(path(room, "/expenses/" + expense + "/payments"), user, body));
    }

    public void verify(long payee, long paymentId) {
        call(post(path(room, "/payments/" + paymentId + "/verify"), payee, null));
    }

    public void voidExpense(long user, long expense) {
        call(post(path(room, "/expenses/" + expense + "/void"), user, Map.of("reason", "entered twice")));
    }

    public static String path(long room, String suffix) {
        return "/api/rooms/" + room + suffix;
    }

    public MockHttpServletRequestBuilder getAs(long user, String path) {
        return get(path).header("Authorization", "Bearer " + fx.tokenFor(user));
    }

    private MockHttpServletRequestBuilder post(String path, long user, Object body) {
        try {
            MockHttpServletRequestBuilder b = org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(path)
                    .header("Authorization", "Bearer " + fx.tokenFor(user))
                    .header("Idempotency-Key", UUID.randomUUID().toString())
                    .contentType(MediaType.APPLICATION_JSON);
            return body == null ? b : b.content(json.writeValueAsString(body));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private String call(MockHttpServletRequestBuilder request) {
        try {
            var result = mvc.perform(request).andExpect(status().isOk()).andReturn();
            return result.getResponse().getContentAsString();
        } catch (Exception e) {
            throw new IllegalStateException("DesignSample call failed", e);
        }
    }

    private long idOf(MockHttpServletRequestBuilder request) {
        Number id = JsonPath.read(call(request), "$.data.id");
        return id.longValue();
    }
}
