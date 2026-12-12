package com.tongshe.web;

import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import com.tongshe.common.result.Result;
import com.tongshe.support.Fixtures;
import com.tongshe.support.IntegrationTest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@Import({ErrorMappingTest.TestEndpoints.class, Fixtures.class})
class ErrorMappingTest extends IntegrationTest {

    @Autowired
    Fixtures fx;

    /** The /api/_t endpoints sit behind the auth interceptor like every other /api path. */
    private String bearer() {
        return "Bearer " + fx.tokenFor(fx.user("Tester", "tester"));
    }

    @Test
    void appException_mapsToStatusAndErrorCode() throws Exception {
        mvc.perform(get("/api/_t/conflict").header("Authorization", bearer()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value(0))
                .andExpect(jsonPath("$.errorCode").value("VERSION_CONFLICT"))
                .andExpect(jsonPath("$.msg").value("Expense updated"));
    }

    @Test
    void appException_withDefaultMessage_usesCodeDefault() throws Exception {
        mvc.perform(get("/api/_t/forbidden").header("Authorization", bearer()))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("FORBIDDEN_ROOM"))
                .andExpect(jsonPath("$.msg").value(ErrorCode.FORBIDDEN_ROOM.defaultMessage()));
    }

    @Test
    void beanValidation_returns400Validation() throws Exception {
        mvc.perform(post("/api/_t/valid").header("Authorization", bearer()).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"))
                .andExpect(jsonPath("$.msg").value(containsString("title")));
    }

    @Test
    void unknownException_returns500WithoutStack() throws Exception {
        mvc.perform(get("/api/_t/boom").header("Authorization", bearer()))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.errorCode").value("INTERNAL"))
                .andExpect(content().string(not(containsString("Exception"))))
                .andExpect(content().string(not(containsString("secret detail"))));
    }

    @Test
    void bigDecimal_serializedAsTwoDecimalString() throws Exception {
        mvc.perform(get("/api/_t/money").header("Authorization", bearer()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.amount").value("248.60"))
                .andExpect(jsonPath("$.data.whole").value("5.00"));
    }

    @Test
    void instant_serializedIso() throws Exception {
        mvc.perform(get("/api/_t/time").header("Authorization", bearer()))
                .andExpect(jsonPath("$.data.at").value("2026-12-10T01:00:00Z"));
    }

    @Test
    void localDate_serializedAsIsoDate() throws Exception {
        mvc.perform(get("/api/_t/time").header("Authorization", bearer()))
                .andExpect(jsonPath("$.data.on").value("2026-12-10"));
    }

    @Test
    void cors_allowsConfiguredOrigin() throws Exception {
        mvc.perform(options("/api/_t/money")
                        .header("Origin", "http://localhost:5173")
                        .header("Access-Control-Request-Method", "GET")
                        .header("Access-Control-Request-Headers", "Authorization,Idempotency-Key"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"))
                .andExpect(header().string("Access-Control-Allow-Headers", containsString("Idempotency-Key")))
                .andExpect(header().doesNotExist("Access-Control-Allow-Credentials"));
    }

    @Test
    void cors_rejectsOtherOrigin() throws Exception {
        mvc.perform(options("/api/_t/money")
                        .header("Origin", "http://evil.example")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isForbidden());
    }

    @Test
    void wrongMethod_returns405Validation() throws Exception {
        mvc.perform(post("/api/_t/money").header("Authorization", bearer()))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"));
    }

    @Test
    void unsupportedMediaType_returns415Validation() throws Exception {
        mvc.perform(post("/api/_t/valid").header("Authorization", bearer()).contentType(MediaType.TEXT_PLAIN).content("x"))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"));
    }

    @Test
    void missingRequestParam_returns400Validation() throws Exception {
        mvc.perform(get("/api/_t/param").header("Authorization", bearer()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("VALIDATION"))
                .andExpect(jsonPath("$.msg").value(containsString("q")));
    }

    record ValidBody(@NotBlank String title) {
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class TestEndpoints {

        @RestController
        @RequestMapping("/api/_t")
        static class Controller {

            private final Clock clock;

            Controller(Clock clock) {
                this.clock = clock;
            }

            @GetMapping("/conflict")
            Object conflict() {
                throw new AppException(ErrorCode.VERSION_CONFLICT, "Expense updated");
            }

            @GetMapping("/forbidden")
            Object forbidden() {
                throw new AppException(ErrorCode.FORBIDDEN_ROOM);
            }

            @PostMapping("/valid")
            Object valid(@Valid @RequestBody ValidBody body) {
                return body;
            }

            @GetMapping("/param")
            Object param(@RequestParam String q) {
                return q;
            }

            @GetMapping("/boom")
            Object boom() {
                throw new IllegalStateException("secret detail");
            }

            @GetMapping("/money")
            Result<Map<String, BigDecimal>> money() {
                return Result.success(
                        Map.of("amount", new BigDecimal("248.6"), "whole", new BigDecimal("5")));
            }

            @GetMapping("/time")
            Result<Map<String, Object>> time() {
                return Result.success(
                        Map.of("at", Instant.now(clock), "on", LocalDate.of(2026, 12, 10)));
            }
        }
    }

    @org.junit.jupiter.api.Test
    void multipartTooBig_mapsToFileTooLarge() {
        var response = new GlobalExceptionHandler()
                .handleTooLarge(new org.springframework.web.multipart.MaxUploadSizeExceededException(11L * 1024 * 1024));
        org.assertj.core.api.Assertions.assertThat(response.getStatusCode().value()).isEqualTo(400);
        org.assertj.core.api.Assertions.assertThat(response.getBody().getErrorCode()).isEqualTo("FILE_TOO_LARGE");
    }
}
