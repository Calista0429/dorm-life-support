package com.tongshe.storage;

import java.net.URI;
import java.time.Duration;

/** Private blob storage. Objects are never public; readers get a time-limited link. */
public interface ObjectStorage {

    void put(String key, byte[] bytes, String contentType);

    /**
     * A link that serves the object for {@code ttl}. {@code downloadFileName} is the name a browser should show.
     * Returned as a {@link URI} rather than a {@code java.net.URL} because the local-disk store links are relative.
     */
    URI presignGet(String key, Duration ttl, String downloadFileName);
}
