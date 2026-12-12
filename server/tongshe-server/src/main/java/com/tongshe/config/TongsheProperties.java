package com.tongshe.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.time.Duration;

/** All {@code tongshe.*} settings. Required values are validated where they are used (JwtService, BootstrapRunner). */
@Data
@Component
@ConfigurationProperties("tongshe")
public class TongsheProperties {

    private Jwt jwt = new Jwt();
    private Cors cors = new Cors();
    private Storage storage = new Storage();
    private Bootstrap bootstrap = new Bootstrap();

    @Data
    public static class Jwt {
        /** HMAC secret, at least 32 bytes. */
        private String secret;
        private Duration ttl = Duration.ofDays(7);
    }

    @Data
    public static class Cors {
        private String[] allowedOrigins = {"http://localhost:5173"};
    }

    @Data
    public static class Storage {
        private String endpoint;
        private String accessKey;
        private String secretKey;
        private String bucket;
        private String region;
        /** Root directory of the dev-only local store (profile local-storage). */
        private String localDir = "./.local-storage";
    }

    @Data
    public static class Bootstrap {
        private boolean enabled;
        private String adminName;
        private String adminAccount;
        private String adminPassword;
        private String apartment;
        private String building;
        private String roomNo;
        private String timezone = "Asia/Shanghai";
    }
}
