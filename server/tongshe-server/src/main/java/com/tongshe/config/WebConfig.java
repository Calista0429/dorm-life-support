package com.tongshe.config;

import com.tongshe.web.AuthInterceptor;
import com.tongshe.web.RoomAccessInterceptor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * CORS for the browser client. Auth is a bearer token in a header, so no cookies or credentials are involved.
 */
@Configuration
public class WebConfig implements WebMvcConfigurer {

    private final TongsheProperties properties;
    private final AuthInterceptor authInterceptor;
    private final RoomAccessInterceptor roomAccessInterceptor;

    public WebConfig(TongsheProperties properties, AuthInterceptor authInterceptor,
                     RoomAccessInterceptor roomAccessInterceptor) {
        this.properties = properties;
        this.authInterceptor = authInterceptor;
        this.roomAccessInterceptor = roomAccessInterceptor;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(authInterceptor).addPathPatterns("/api/**").order(0);
        registry.addInterceptor(roomAccessInterceptor)
                .addPathPatterns("/api/rooms/{roomId}/**", "/api/rooms/{roomId}").order(1);
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOrigins(properties.getCors().getAllowedOrigins())
                .allowedMethods("GET", "POST", "PUT", "DELETE", "OPTIONS")
                .allowedHeaders("Authorization", "Content-Type", "Idempotency-Key")
                .allowCredentials(false)
                .maxAge(3600);
    }
}
