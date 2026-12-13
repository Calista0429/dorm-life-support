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

/** Task 4 / Q12: repair costs are ordinary expenses whose repair_id points at a ticket in the same room. */
@Import(Fixtures.class)
class RepairCostLinkTest extends IntegrationTest {

    @Autowired
    Fixtures fx;
    @Autowired
    ObjectMapper json;

    long room;
    long lin;
    long zhou;
    String linToken;

    @BeforeEach
    void setUp() {
        room = fx.room();
        lin = fx.user("Lin Xiao", "lin");
        zhou = fx.user("Zhou", "zhou");
        fx.member(room, lin, Role.ADMIN);
        fx.member(room, zhou, Role.MEMBER);
        linToken = fx.tokenFor(lin);
    }

    long ticket(long roomId, String code, String status) {
        jdbc.update("INSERT INTO repair_ticket (room_id, code, title, location, description, status, reporter_id, "
                + "created_at, updated_at) VALUES (?,?,?,?,?,?,?,NOW(3),NOW(3))",
                roomId, code, "Leaking tap", "Bathroom", "Drips", status, lin);
        return jdbc.queryForObject("SELECT MAX(id) FROM repair_ticket", Long.class);
    }

    Map<String, Object> body(Long repairId) {
        Map<String, Object> b = new LinkedHashMap<>();
        b.put("title", "Plumber");
        b.put("amount", "60.00");
        b.put("category", "REPAIRS");
        b.put("payerId", lin);
        b.put("occurredOn", "2026-12-10");
        b.put("splitMethod", "EQUAL");
        b.put("participants", List.of(Map.of("userId", lin), Map.of("userId", zhou)));
        if (repairId != null) {
            b.put("repairId", repairId);
        }
        return b;
    }

    ResultActions create(String key, Map<String, Object> body) throws Exception {
        return mvc.perform(post("/api/rooms/" + room + "/expenses").header("Authorization", "Bearer " + linToken)
                .header("Idempotency-Key", key).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(body)));
    }

    long createId(Long repairId) throws Exception {
        String res = create(UUID.randomUUID().toString(), body(repairId)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return ((Number) JsonPath.read(res, "$.data.id")).longValue();
    }

    ResultActions repairDetail(long id) throws Exception {
        return mvc.perform(get("/api/rooms/" + room + "/repairs/" + id).header("Authorization", "Bearer " + linToken));
    }

    ResultActions voidExpense(long id) throws Exception {
        return mvc.perform(post("/api/rooms/" + room + "/expenses/" + id + "/void")
                .header("Authorization", "Bearer " + linToken).contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"mistake\"}"));
    }

    @Test
    void create_withRepairId_detailShowsRepairRef() throws Exception {
        long repair = ticket(room, "R-202612-001", "ACCEPTED");
        long id = createId(repair);
        mvc.perform(get("/api/rooms/" + room + "/expenses/" + id).header("Authorization", "Bearer " + linToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.repair.id").value(repair))
                .andExpect(jsonPath("$.data.repair.code").value("R-202612-001"))
                .andExpect(jsonPath("$.data.repair.title").value("Leaking tap"))
                .andExpect(jsonPath("$.data.repair.status").value("ACCEPTED"));
        assertThat(jdbc.queryForObject("SELECT repair_id FROM expense WHERE id = ?", Long.class, id)).isEqualTo(repair);
    }

    @Test
    void create_withoutRepairId_detailHasNoRepair() throws Exception {
        long id = createId(null);
        mvc.perform(get("/api/rooms/" + room + "/expenses/" + id).header("Authorization", "Bearer " + linToken))
                .andExpect(jsonPath("$.data.repair").doesNotExist());
    }

    @Test
    void create_repairFromOtherRoom_rejected() throws Exception {
        long other = fx.room();
        long foreign = ticket(other, "R-202612-001", "SUBMITTED");
        create(UUID.randomUUID().toString(), body(foreign)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"))
                .andExpect(jsonPath("$.msg").value("This repair can't be linked"));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM expense", Integer.class)).isZero();
    }

    @Test
    void create_unknownRepair_rejected() throws Exception {
        create(UUID.randomUUID().toString(), body(999999L)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.msg").value("This repair can't be linked"));
    }

    @Test
    void create_repairCancelled_rejected() throws Exception {
        long repair = ticket(room, "R-202612-001", "CANCELLED");
        create(UUID.randomUUID().toString(), body(repair)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("INVALID_STATE"))
                .andExpect(jsonPath("$.msg").value("This repair was withdrawn"));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM expense", Integer.class)).isZero();
    }

    @Test
    void create_repairDone_allowed() throws Exception {
        long repair = ticket(room, "R-202612-001", "DONE");
        create(UUID.randomUUID().toString(), body(repair)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.repair.status").value("DONE"));
    }

    @Test
    void update_cannotChangeRepairId() throws Exception {
        long repair = ticket(room, "R-202612-001", "ACCEPTED");
        long other = ticket(room, "R-202612-002", "ACCEPTED");
        long id = createId(repair);
        Map<String, Object> edit = body(other); // a stray repairId in a PUT body is ignored
        edit.put("version", 1);
        edit.put("items", List.of());
        edit.put("title", "Plumber again");
        mvc.perform(put("/api/rooms/" + room + "/expenses/" + id).header("Authorization", "Bearer " + linToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(edit)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.title").value("Plumber again"))
                .andExpect(jsonPath("$.data.repair.id").value(repair));
        assertThat(jdbc.queryForObject("SELECT repair_id FROM expense WHERE id = ?", Long.class, id)).isEqualTo(repair);
    }

    @Test
    void create_sameKeyTwice_oneLinkedExpense() throws Exception {
        long repair = ticket(room, "R-202612-001", "ACCEPTED");
        String key = UUID.randomUUID().toString();
        create(key, body(repair)).andExpect(status().isOk());
        create(key, body(repair)).andExpect(status().isOk());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM expense WHERE repair_id = ?", Integer.class, repair))
                .isEqualTo(1);
    }

    @Test
    void repairDetail_listsActiveLinkedExpensesOnly() throws Exception {
        long repair = ticket(room, "R-202612-001", "ACCEPTED");
        long first = createId(repair);
        long second = createId(repair);
        voidExpense(first).andExpect(status().isOk());
        repairDetail(repair).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.linkedExpenses.length()").value(1))
                .andExpect(jsonPath("$.data.linkedExpenses[0].id").value(second))
                .andExpect(jsonPath("$.data.permissions.hasLinkedCosts").value(true));
    }

    @Test
    void repairDetail_allLinkedVoided_hasLinkedCostsFalse() throws Exception {
        long repair = ticket(room, "R-202612-001", "ACCEPTED");
        long only = createId(repair);
        repairDetail(repair).andExpect(jsonPath("$.data.permissions.hasLinkedCosts").value(true));
        voidExpense(only).andExpect(status().isOk());
        repairDetail(repair).andExpect(jsonPath("$.data.linkedExpenses.length()").value(0))
                .andExpect(jsonPath("$.data.permissions.hasLinkedCosts").value(false));
    }
}
