package com.tongshe.aspect;

import com.tongshe.annotation.AutoFill;
import com.tongshe.common.constant.AutoFillConstant;
import com.tongshe.common.enumeration.OperationType;
import org.aspectj.lang.JoinPoint;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.annotation.Before;
import org.aspectj.lang.annotation.Pointcut;
import org.aspectj.lang.reflect.MethodSignature;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Instant;

/**
 * Fills {@code createdAt}/{@code updatedAt} on the entity passed as the first argument of an
 * {@link AutoFill}-annotated mapper method. INSERT sets both; UPDATE sets {@code updatedAt} only.
 */
@Aspect
@Component
public class AutoFillAspect {

    private final Clock clock;

    public AutoFillAspect(Clock clock) {
        this.clock = clock;
    }

    @Pointcut("execution(* com.tongshe.mapper.*.*(..)) && @annotation(com.tongshe.annotation.AutoFill)")
    public void autoFillPointCut() {
    }

    @Before("autoFillPointCut()")
    public void autoFill(JoinPoint joinPoint) {
        MethodSignature signature = (MethodSignature) joinPoint.getSignature();
        OperationType operationType = signature.getMethod().getAnnotation(AutoFill.class).value();
        Object entity = joinPoint.getArgs()[0];
        Instant now = clock.instant();

        try {
            if (operationType == OperationType.INSERT) {
                entity.getClass().getMethod(AutoFillConstant.SET_CREATED_AT, Instant.class).invoke(entity, now);
            }
            entity.getClass().getMethod(AutoFillConstant.SET_UPDATED_AT, Instant.class).invoke(entity, now);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException("Cannot auto-fill timestamps on " + entity.getClass().getName(), e);
        }
    }
}
