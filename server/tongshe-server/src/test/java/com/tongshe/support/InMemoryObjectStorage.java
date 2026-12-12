package com.tongshe.support;

import com.tongshe.storage.ObjectStorage;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

import java.net.URI;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** In-memory stand-in for the object store. Tests read stored bytes back with {@link #get(String)}. */
public class InMemoryObjectStorage implements ObjectStorage {

    private final Map<String, byte[]> objects = new ConcurrentHashMap<>();
    private final Map<String, String> contentTypes = new ConcurrentHashMap<>();

    @Override
    public void put(String key, byte[] bytes, String contentType) {
        objects.put(key, bytes.clone());
        contentTypes.put(key, contentType);
    }

    @Override
    public URI presignGet(String key, Duration ttl, String downloadFileName) {
        return URI.create("https://fake-storage.local/" + key + "?ttl=" + ttl.toSeconds());
    }

    public byte[] get(String key) {
        return objects.get(key);
    }

    public String contentType(String key) {
        return contentTypes.get(key);
    }

    public int count() {
        return objects.size();
    }

    public void clear() {
        objects.clear();
        contentTypes.clear();
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class Config {
        @Bean
        @Primary
        InMemoryObjectStorage inMemoryObjectStorage() {
            return new InMemoryObjectStorage();
        }
    }
}
