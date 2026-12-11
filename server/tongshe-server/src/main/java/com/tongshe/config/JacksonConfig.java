package com.tongshe.config;

import org.springframework.boot.jackson.autoconfigure.JsonMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.core.JsonGenerator;
import tools.jackson.databind.SerializationContext;
import tools.jackson.databind.ValueSerializer;
import tools.jackson.databind.module.SimpleModule;

import java.math.BigDecimal;

/**
 * JSON shape for money: amounts leave the API as strings with exactly two decimals. Jackson 3 already writes
 * {@code Instant} as ISO-8601 ({@code ...Z}) and {@code LocalDate} as {@code yyyy-MM-dd}.
 */
@Configuration
public class JacksonConfig {

    @Bean
    JsonMapperBuilderCustomizer moneyAsString() {
        SimpleModule module = new SimpleModule("tongshe-money");
        module.addSerializer(BigDecimal.class, new MoneySerializer());
        return builder -> builder.addModule(module);
    }

    static class MoneySerializer extends ValueSerializer<BigDecimal> {
        @Override
        public void serialize(BigDecimal value, JsonGenerator gen, SerializationContext ctxt) {
            gen.writeString(value.setScale(2).toPlainString());
        }
    }
}
