package com.tongshe.ledger;

import com.jayway.jsonpath.JsonPath;
import com.tongshe.pojo.enums.Role;
import com.tongshe.support.Fixtures;
import com.tongshe.support.IntegrationTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.ObjectMapper;

import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(Fixtures.class)
class PurchaseListTest extends IntegrationTest {

    @Autowired
    Fixtures fx;
    @Autowired
    ObjectMapper json;

    long room;
    long lin;
    long zhou;
    long chen;
    long wu;

    @BeforeEach
    void setUp() {
        room = fx.room();
        lin = fx.user("Lin Xiao", "lin");
        zhou = fx.user("Zhou Yu", "zhou");
        chen = fx.user("Chen Hao", "chen");
        wu = fx.user("Wu Fei", "wu");
        fx.member(room, lin, Role.ADMIN);
        fx.member(room, zhou, Role.MEMBER);
        fx.member(room, chen, Role.MEMBER);
        fx.member(room, wu, Role.MEMBER);
    }

    static Map<String, String> item(String name, String quantity, String amount) {
        Map<String, String> m = new LinkedHashMap<>();
        m.put("name", name);
        m.put("quantity", quantity);
        m.put("amount", amount);
        return m;
    }

    long purchase(String title, String occurredOn, String amount, List<Map<String, String>> items, long... people)
            throws Exception {
        Map<String, Object> b = new LinkedHashMap<>();
        b.put("title", title);
        b.put("amount", amount);
        b.put("category", "SUPPLIES");
        b.put("payerId", lin);
        b.put("occurredOn", occurredOn);
        b.put("splitMethod", "EQUAL");
        List<Map<String, Long>> participants = new ArrayList<>();
        for (long p : people.length == 0 ? new long[]{lin, zhou} : people) {
            participants.add(Map.of("userId", p));
        }
        b.put("participants", participants);
        if (items != null) {
            b.put("items", items);
        }
        String response = mvc.perform(post("/api/rooms/" + room + "/expenses")
                        .header("Authorization", "Bearer " + fx.tokenFor(lin))
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(b)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return ((Number) JsonPath.read(response, "$.data.id")).longValue();
    }

    ResultActions list(long user, String query) throws Exception {
        return mvc.perform(get("/api/rooms/" + room + "/purchases" + query)
                .header("Authorization", "Bearer " + fx.tokenFor(user)));
    }

    @Test
    void list_otherRoomsPurchaseNeverAppears() throws Exception {
        long mine = purchase("Mine", "2026-12-10", "10.00", List.of(item("Soap", null, "10.00")));
        long roomA = room;
        room = fx.room(); // a second room; Lin is its admin too, which is fine: the list is scoped by the path room
        fx.member(room, lin, Role.ADMIN);
        long theirs = purchase("Theirs", "2026-12-10", "20.00", List.of(item("Tissue", null, "20.00")), lin);
        room = roomA;

        list(zhou, "").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(1))
                .andExpect(jsonPath("$.data.records.length()").value(1))
                .andExpect(jsonPath("$.data.records[0].expenseId").value(mine))
                .andExpect(jsonPath("$.data.records[?(@.expenseId == " + theirs + ")]").isEmpty());
    }

    @Test
    void list_onlyActiveExpensesWithItems() throws Exception {
        long withItems = purchase("Bought", "2026-12-10", "10.00", List.of(item("Soap", null, "10.00")));
        purchase("Plain", "2026-12-10", "10.00", null);
        long voided = purchase("Voided", "2026-12-10", "10.00", List.of(item("Tissue", null, "10.00")));
        mvc.perform(post("/api/rooms/" + room + "/expenses/" + voided + "/void")
                        .header("Authorization", "Bearer " + fx.tokenFor(lin))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"Wrong bill\"}"))
                .andExpect(status().isOk());

        list(zhou, "").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(1))
                .andExpect(jsonPath("$.data.records.length()").value(1))
                .andExpect(jsonPath("$.data.records[0].expenseId").value(withItems))
                .andExpect(jsonPath("$.data.records[0].title").value("Bought"))
                .andExpect(jsonPath("$.data.records[0].payerName").value("Lin Xiao"))
                .andExpect(jsonPath("$.data.records[0].totalAmount").value("10.00"))
                .andExpect(jsonPath("$.data.records[0].code").isNotEmpty());
    }

    @Test
    void list_cardShowsFirstThreeItemsAndCount() throws Exception {
        purchase("Bought", "2026-12-10", "10.00", List.of(item("A", "1", "1.00"), item("B", null, "2.00"),
                item("C", "3 pcs", "3.00"), item("D", null, "4.00")));

        list(lin, "").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.records[0].itemCount").value(4))
                .andExpect(jsonPath("$.data.records[0].items.length()").value(3))
                .andExpect(jsonPath("$.data.records[0].items[0].name").value("A"))
                .andExpect(jsonPath("$.data.records[0].items[0].quantity").value("1"))
                .andExpect(jsonPath("$.data.records[0].items[1].name").value("B"))
                .andExpect(jsonPath("$.data.records[0].items[1].quantity").isEmpty())
                .andExpect(jsonPath("$.data.records[0].items[2].name").value("C"))
                .andExpect(jsonPath("$.data.records[0].items[2].amount").value("3.00"));
    }

    @Test
    void list_settledCount() throws Exception {
        long expense = purchase("Bought", "2026-12-10", "40.00", List.of(item("Soap", null, "40.00")),
                lin, zhou, chen, wu);
        String bearer = "Bearer " + fx.tokenFor(zhou);
        mvc.perform(post("/api/rooms/" + room + "/expenses/" + expense + "/confirm")
                        .header("Authorization", bearer).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":1}"))
                .andExpect(status().isOk());
        mvc.perform(post("/api/rooms/" + room + "/expenses/" + expense + "/payments")
                        .header("Authorization", bearer).header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":1,\"acknowledged\":true,\"method\":\"WECHAT\",\"paidAt\":\""
                                + clock.instant().minus(Duration.ofHours(1)) + "\"}"))
                .andExpect(status().isOk());
        long paymentId = jdbc.queryForObject("SELECT id FROM payment ORDER BY id DESC LIMIT 1", Long.class);
        mvc.perform(post("/api/rooms/" + room + "/payments/" + paymentId + "/verify")
                        .header("Authorization", "Bearer " + fx.tokenFor(lin))
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk());

        list(lin, "").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.records[0].participantCount").value(4))
                .andExpect(jsonPath("$.data.records[0].settledCount").value(2))
                .andExpect(jsonPath("$.data.records[0].paymentState").value("PARTIAL"));
    }

    @Test
    void list_otherRoom_forbidden() throws Exception {
        long stranger = fx.user("Stranger", "stranger");
        list(stranger, "").andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("FORBIDDEN_ROOM"));
    }

    @Test
    void list_orderedByOccurredOnDesc() throws Exception {
        List<Map<String, String>> items = List.of(item("Soap", null, "10.00"));
        long oldest = purchase("Oldest", "2026-12-01", "10.00", items);
        long newest = purchase("Newest", "2026-12-09", "10.00", items);
        long sameDayLater = purchase("SameDayLater", "2026-12-01", "10.00", items);

        list(lin, "").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.records[0].expenseId").value(newest))
                .andExpect(jsonPath("$.data.records[1].expenseId").value(sameDayLater))
                .andExpect(jsonPath("$.data.records[2].expenseId").value(oldest));
    }

    @Test
    void list_paging() throws Exception {
        List<Map<String, String>> items = List.of(item("Soap", null, "10.00"));
        purchase("One", "2026-12-01", "10.00", items);
        purchase("Two", "2026-12-02", "10.00", items);
        purchase("Three", "2026-12-03", "10.00", items);

        list(lin, "?page=2&pageSize=2").andExpect(status().isOk())
                .andExpect(jsonPath("$.data.total").value(3))
                .andExpect(jsonPath("$.data.records.length()").value(1))
                .andExpect(jsonPath("$.data.records[0].title").value("One"));
        list(lin, "?page=0").andExpect(status().isBadRequest()).andExpect(jsonPath("$.errorCode").value("VALIDATION"));
        list(lin, "?pageSize=51").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"));
    }
}
