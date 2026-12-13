package com.tongshe.web;

import com.tongshe.common.context.BaseContext;
import com.tongshe.common.exception.AppException;
import com.tongshe.common.exception.ErrorCode;
import com.tongshe.mapper.UserMapper;
import com.tongshe.pojo.entity.User;
import com.tongshe.service.impl.JwtService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.util.AntPathMatcher;
import org.springframework.web.servlet.HandlerInterceptor;

import java.util.Optional;

/**
 * Reads {@code Authorization: Bearer <jwt>} and stores the user id in {@link BaseContext}. Login is open; the invite
 * preview and join endpoints are open too, but still pick up a token when one is sent.
 */
@Component
public class AuthInterceptor implements HandlerInterceptor {

    private static final AntPathMatcher MATCHER = new AntPathMatcher();
    private static final String BEARER = "Bearer ";

    private final JwtService jwtService;
    private final UserMapper userMapper;

    public AuthInterceptor(JwtService jwtService, UserMapper userMapper) {
        this.jwtService = jwtService;
        this.userMapper = userMapper;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }
        String path = request.getRequestURI().substring(request.getContextPath().length());
        if (MATCHER.match("/api/auth/login", path)) {
            return true;
        }
        Optional<User> user = authenticate(request);
        if (user.isPresent()) {
            if (user.get().isMustChangePassword() && !isAllowedWhileChangeRequired(request, path)) {
                throw new AppException(ErrorCode.PASSWORD_CHANGE_REQUIRED);
            }
            BaseContext.setCurrentId(user.get().getId());
            return true;
        }
        if (isTokenOptional(request, path)) {
            return true;
        }
        throw new AppException(ErrorCode.UNAUTHORIZED);
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, Exception ex) {
        BaseContext.removeCurrentId();
    }

    private static boolean isTokenOptional(HttpServletRequest request, String path) {
        return ("GET".equals(request.getMethod()) && MATCHER.match("/api/invites/*", path))
                || MATCHER.match("/api/invites/*/join", path);
    }

    /** A forced password change leaves only reading the profile and setting the new password. */
    private static boolean isAllowedWhileChangeRequired(HttpServletRequest request, String path) {
        return ("GET".equals(request.getMethod()) && MATCHER.match("/api/me", path))
                || ("PUT".equals(request.getMethod()) && MATCHER.match("/api/me/password", path));
    }

    /** A token is accepted only if it is valid, its user still exists and the token version is current. */
    private Optional<User> authenticate(HttpServletRequest request) {
        String header = request.getHeader("Authorization");
        if (header == null || !header.startsWith(BEARER)) {
            return Optional.empty();
        }
        return jwtService.parse(header.substring(BEARER.length()).trim())
                .map(claims -> {
                    User user = userMapper.findById(claims.userId());
                    return user != null && user.getTokenVersion() == claims.tokenVersion() ? user : null;
                });
    }
}
