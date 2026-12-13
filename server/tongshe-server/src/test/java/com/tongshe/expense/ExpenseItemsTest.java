package com.tongshe.expense;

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

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import(Fixtures.class)
class ExpenseItemsTest extends IntegrationTest {

    @Autowired
    Fixtures fx;
    @Autowired
    ObjectMapper json;

    long room;
    long lin;
    long zhou;

    @BeforeEach
    void setUp() {
        room = fx.room();
        lin = fx.user("Lin Xiao", "lin");
        zhou = fx.user("Zhou", "zhou");
        fx.member(room, lin, Role.ADMIN);
        fx.member(room, zhou, Role.MEMBER);
    }

    static Map<String, String> item(String name, String quantity, String amount) {
        Map<String, String> m = new LinkedHashMap<>();
        m.put("name", name);
        m.put("quantity", quantity);
        m.put("amount", amount);
        return m;
    }

    Map<String, Object> body(String amount, List<Map<String, String>> items) {
        Map<String, Object> b = new LinkedHashMap<>();
        b.put("title", "Supplies");
        b.put("amount", amount);
        b.put("category", "SUPPLIES");
        b.put("payerId", lin);
        b.put("occurredOn", LocalDate.of(2026, 12, 10).toString());
        b.put("splitMethod", "EQUAL");
        b.put("participants", List.of(Map.of("userId", lin), Map.of("userId", zhou)));
        if (items != null) {
            b.put("items", items);
        }
        return b;
    }

    ResultActions create(Map<String, Object> body) throws Exception {
        return mvc.perform(post("/api/rooms/" + room + "/expenses")
                .header("Authorization", "Bearer " + fx.tokenFor(lin))
                .header("Idempotency-Key", UUID.randomUUID().toString())
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)));
    }

    long created(Map<String, Object> body) throws Exception {
        String response = create(body).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return ((Number) JsonPath.read(response, "$.data.id")).longValue();
    }

    ResultActions edit(long expense, Map<String, Object> body) throws Exception {
        Map<String, Object> b = new LinkedHashMap<>(body);
        b.put("version", 1);
        return mvc.perform(put("/api/rooms/" + room + "/expenses/" + expense)
                .header("Authorization", "Bearer " + fx.tokenFor(lin))
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(b)));
    }

    List<Map<String, String>> threeItems() {
        return List.of(item("Dish soap", "2 bottles", "36.00"), item("Toilet paper", "2 rolls", "48.00"),
                item("Trash bags", null, "20.00"));
    }

    /** An expense with items where Zhou has confirmed and recorded a payment (PENDING_VERIFY). */
    long expenseWithPayment() throws Exception {
        long expense = created(body("104.00", threeItems()));
        mvc.perform(post("/api/rooms/" + room + "/expenses/" + expense + "/confirm")
                        .header("Authorization", "Bearer " + fx.tokenFor(zhou))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"version\":1}"))
                .andExpect(status().isOk());
        mvc.perform(post("/api/rooms/" + room + "/expenses/" + expense + "/payments")
                        .header("Authorization", "Bearer " + fx.tokenFor(zhou))
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"version\":1,\"acknowledged\":true,\"method\":\"WECHAT\",\"paidAt\":\""
                                + clock.instant().minus(Duration.ofHours(1)) + "\"}"))
                .andExpect(status().isOk());
        return expense;
    }

    String eventPayload(long expense, String type) {
        return jdbc.queryForObject("SELECT payload FROM expense_event WHERE expense_id=? AND type=? ORDER BY id DESC LIMIT 1",
                String.class, expense, type);
    }

    @Test
    void create_withItems_returnsItemsInOrder() throws Exception {
        create(body("104.00", threeItems())).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items.length()").value(3))
                .andExpect(jsonPath("$.data.items[0].name").value("Dish soap"))
                .andExpect(jsonPath("$.data.items[0].quantity").value("2 bottles"))
                .andExpect(jsonPath("$.data.items[0].amount").value(36.0))
                .andExpect(jsonPath("$.data.items[1].name").value("Toilet paper"))
                .andExpect(jsonPath("$.data.items[2].name").value("Trash bags"))
                .andExpect(jsonPath("$.data.items[2].quantity").isEmpty())
                .andExpect(jsonPath("$.data.repair").isEmpty());
    }

    @Test
    void create_itemsSumExactCents_accepted() throws Exception {
        create(body("100.00", List.of(item("A", null, "33.33"), item("B", null, "33.33"), item("C", null, "33.34"))))
                .andExpect(status().isOk());
        create(body("0.30", List.of(item("A", null, "0.10"), item("B", null, "0.20")))).andExpect(status().isOk());
    }

    @Test
    void create_itemsSumMismatch_rejected() throws Exception {
        create(body("100.00", List.of(item("A", null, "50.00"), item("B", null, "49.99"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("ITEM_SUM_MISMATCH"))
                .andExpect(jsonPath("$.msg").value("Items add up to ¥ 99.99, total is ¥ 100.00 (¥ 0.01 short)."));
    }

    @Test
    void create_21Items_rejected() throws Exception {
        List<Map<String, String>> items = new ArrayList<>();
        for (int i = 0; i < 21; i++) {
            items.add(item("Item " + i, null, "1.00"));
        }
        create(body("21.00", items)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"))
                .andExpect(jsonPath("$.msg").value("At most 20 items"));
    }

    @Test
    void create_itemNameBlank_rejected() throws Exception {
        create(body("10.00", List.of(item("  ", null, "10.00")))).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"));
    }

    @Test
    void create_itemAmountZero_rejected() throws Exception {
        create(body("10.00", List.of(item("A", null, "0.00"), item("B", null, "10.00"))))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errorCode").value("INVALID_AMOUNT"));
    }

    @Test
    void create_withItems_createdPayloadHasItemCount() throws Exception {
        long expense = created(body("104.00", threeItems()));
        assertThat(JsonPath.<Integer>read(eventPayload(expense, "CREATED"), "$.itemCount")).isEqualTo(3);
    }

    @Test
    void update_itemsRenamedAfterPayment_allowed() throws Exception {
        long expense = expenseWithPayment();
        List<Map<String, String>> renamed = List.of(item("Dishwashing soap", "2 bottles", "36.00"),
                item("Toilet paper", "2 rolls", "48.00"), item("Trash bags", null, "20.00"));
        edit(expense, body("104.00", renamed)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items[0].name").value("Dishwashing soap"))
                .andExpect(jsonPath("$.data.shares[?(@.userId==" + zhou + ")].paymentStatus").value("PENDING_VERIFY"));
        String payload = eventPayload(expense, "UPDATED");
        assertThat(JsonPath.<Boolean>read(payload, "$.reconfirm")).isFalse();
        assertThat(JsonPath.<String>read(payload, "$.fromItems[0].name")).isEqualTo("Dish soap");
        assertThat(JsonPath.<String>read(payload, "$.toItems[0].name")).isEqualTo("Dishwashing soap");
        assertThat(jdbc.queryForObject("SELECT status FROM payment", String.class)).isEqualTo("PENDING_VERIFY");
        assertThat(jdbc.queryForObject("SELECT payment_status FROM expense_share WHERE user_id=? AND expense_version=2",
                String.class, zhou)).isEqualTo("PENDING_VERIFY");
    }

    @Test
    void update_itemsChangeTotalAfterPayment_locked() throws Exception {
        long expense = expenseWithPayment();
        edit(expense, body("110.00", List.of(item("Dish soap", "2 bottles", "42.00"),
                item("Toilet paper", "2 rolls", "48.00"), item("Trash bags", null, "20.00"))))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("EXPENSE_LOCKED"));
    }

    @Test
    void update_removeAllItems_keepsExpense() throws Exception {
        long expense = created(body("104.00", threeItems()));
        edit(expense, body("104.00", List.of())).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items.length()").value(0))
                .andExpect(jsonPath("$.data.totalAmount").value(104.0));
        mvc.perform(get("/api/rooms/" + room + "/expenses/" + expense)
                        .header("Authorization", "Bearer " + fx.tokenFor(lin)))
                .andExpect(jsonPath("$.data.items.length()").value(0));
    }

    @Test
    void update_itemsOmitted_rejectedAndItemsKept() throws Exception {
        long expense = created(body("104.00", threeItems()));
        edit(expense, body("104.00", null)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"))
                .andExpect(jsonPath("$.msg").value("items is required"));
        mvc.perform(get("/api/rooms/" + room + "/expenses/" + expense)
                        .header("Authorization", "Bearer " + fx.tokenFor(lin)))
                .andExpect(jsonPath("$.data.items.length()").value(3))
                .andExpect(jsonPath("$.data.version").value(1));
    }

    @Test
    void update_sameItems_noItemsInPayload() throws Exception {
        long expense = created(body("104.00", threeItems()));
        Map<String, Object> b = body("104.00", threeItems());
        b.put("title", "Renamed supplies");
        edit(expense, b).andExpect(status().isOk()).andExpect(jsonPath("$.data.items.length()").value(3));
        assertThat(eventPayload(expense, "UPDATED")).doesNotContain("fromItems").doesNotContain("toItems");
    }
}
