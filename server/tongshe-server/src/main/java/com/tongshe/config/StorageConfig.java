package com.tongshe.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.util.StringUtils;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3Configuration;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

import java.net.URI;

/** One S3 client and one presigner from {@code tongshe.storage}. Not built when the local-disk store is on. */
@Configuration(proxyBeanMethods = false)
@Profile("!local-storage")
public class StorageConfig {

    @Bean(destroyMethod = "close")
    S3Client s3Client(TongsheProperties properties) {
        TongsheProperties.Storage s = properties.getStorage();
        var builder = S3Client.builder().region(Region.of(s.getRegion()));
        if (hasKeys(s)) {
            builder.credentialsProvider(credentials(s));
        }
        if (StringUtils.hasText(s.getEndpoint())) {
            builder.endpointOverride(URI.create(s.getEndpoint()))
                    .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(true).build());
        }
        return builder.build();
    }

    @Bean(destroyMethod = "close")
    S3Presigner s3Presigner(TongsheProperties properties) {
        TongsheProperties.Storage s = properties.getStorage();
        var builder = S3Presigner.builder().region(Region.of(s.getRegion()));
        if (hasKeys(s)) {
            builder.credentialsProvider(credentials(s));
        }
        if (StringUtils.hasText(s.getEndpoint())) {
            builder.endpointOverride(URI.create(s.getEndpoint()))
                    .serviceConfiguration(S3Configuration.builder().pathStyleAccessEnabled(true).build());
        }
        return builder.build();
    }

    private static boolean hasKeys(TongsheProperties.Storage s) {
        return StringUtils.hasText(s.getAccessKey()) && StringUtils.hasText(s.getSecretKey());
    }

    private static StaticCredentialsProvider credentials(TongsheProperties.Storage s) {
        return StaticCredentialsProvider.create(AwsBasicCredentials.create(s.getAccessKey(), s.getSecretKey()));
    }
}
