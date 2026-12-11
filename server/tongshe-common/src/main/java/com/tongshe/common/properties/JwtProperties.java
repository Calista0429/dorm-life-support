package com.tongshe.common.properties;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.time.Duration;

@Component
@ConfigurationProperties(prefix = "tongshe.jwt")
@Data
public class JwtProperties {

    /** HMAC signing secret, at least 32 bytes. */
    private String secret;

    /** Token lifetime. */
    private Duration ttl;

}
