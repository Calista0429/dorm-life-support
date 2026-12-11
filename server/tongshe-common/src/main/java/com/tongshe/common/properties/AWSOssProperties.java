package com.tongshe.common.properties;


import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Component
@Data
@ConfigurationProperties("tongshe.storage")
public class AWSOssProperties {
    /** Blank for AWS S3; set for an S3-compatible store such as MinIO. */
    private String endpoint;
    private String accessKey;
    private String secretKey;
    private String bucket;
    private String region;
}
