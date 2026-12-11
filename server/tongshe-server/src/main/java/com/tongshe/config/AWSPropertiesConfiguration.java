package com.tongshe.config;

import com.tongshe.common.properties.AWSOssProperties;
import com.tongshe.utils.AWSOssutil;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class AWSPropertiesConfiguration {
    @Bean
    @ConditionalOnMissingBean
    public AWSOssutil awsOssutil(AWSOssProperties awsOssProperties) {
        return new AWSOssutil(awsOssProperties.getEndpoint(), awsOssProperties.getAccessKey(), awsOssProperties.getSecretKey(), awsOssProperties.getBucket(), awsOssProperties.getRegion());
    }
}
