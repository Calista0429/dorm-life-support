package com.tongshe.storage;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

class S3ObjectStorageTest {

    @Test
    void presignGet_expiresIn600s_keepsKeyAndUtf8FileName() {
        S3Presigner presigner = S3Presigner.builder()
                .region(Region.US_EAST_1)
                .credentialsProvider(StaticCredentialsProvider.create(AwsBasicCredentials.create("AKIATEST", "secret")))
                .build();
        S3ObjectStorage storage = new S3ObjectStorage(mock(S3Client.class), presigner, "tongshe-receipts");

        URI url = storage.presignGet("rooms/1/2026/x.png", Duration.ofMinutes(10), "电费 收据.png");

        String text = url.toString();
        assertThat(text).contains("X-Amz-Expires=600").contains("rooms/1/2026/x.png");
        String encodedName = "%E7%94%B5%E8%B4%B9%20%E6%94%B6%E6%8D%AE.png";
        assertThat(text).contains("response-content-disposition=");
        // the query value is itself percent-encoded once more, so decode the query before comparing
        assertThat(url.getQuery()).contains("response-content-disposition=inline; filename*=UTF-8''" + encodedName);
    }

    @Test
    void put_sendsBucketKeyContentType_andNoAcl() {
        S3Client s3 = mock(S3Client.class);
        S3ObjectStorage storage = new S3ObjectStorage(s3, null, "tongshe-receipts");

        storage.put("rooms/1/2026/x.png", "png".getBytes(StandardCharsets.UTF_8), "image/png");

        ArgumentCaptor<PutObjectRequest> captor = ArgumentCaptor.forClass(PutObjectRequest.class);
        verify(s3).putObject(captor.capture(), any(RequestBody.class));
        PutObjectRequest request = captor.getValue();
        assertThat(request.acl()).isNull();
        assertThat(request.contentType()).isEqualTo("image/png");
        assertThat(request.bucket()).isEqualTo("tongshe-receipts");
        assertThat(request.key()).isEqualTo("rooms/1/2026/x.png");
    }
}
