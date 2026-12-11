package com.sky.test;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.redis.core.*;

import java.util.List;
import java.util.Set;
import java.util.concurrent.TimeUnit;

//@SpringBootTest
public class SpringDataRedis {

    @Autowired
    private RedisTemplate redisTemplate;

    @Test
    public void test() {
        System.out.println(redisTemplate);
        ValueOperations ops = redisTemplate.opsForValue();
        HashOperations hashOps = redisTemplate.opsForHash();
        ListOperations listOps = redisTemplate.opsForList();
        SetOperations setOps = redisTemplate.opsForSet();
        ZSetOperations zSetOps = redisTemplate.opsForZSet();



    }

    /**
     * 测试字符串类型
     */
    @Test
    public void testString() {
        redisTemplate.opsForValue().set("city", "Beijing");
        String city = (String) redisTemplate.opsForValue().get("city");
        System.out.println(city);

        redisTemplate.opsForValue().set("code", "1234",3, TimeUnit.MINUTES);

        redisTemplate.opsForValue().setIfAbsent("lock", "1");
        redisTemplate.opsForValue().setIfAbsent("lock", "2");

    }
    /**
     * 测试hash类型
     */
    @Test
    public void testHash(){
        //hget hset hdel hkeys hvals
        HashOperations hashOperations = redisTemplate.opsForHash();
        hashOperations.put("people","name","tom");
        hashOperations.put("people","age","18");

        String name = (String) hashOperations.get("people","name");
//        String age = (String) redisTemplate.opsForHash().get("people","age");

        System.out.println(name);

        Set keys = hashOperations.keys("people");
        List values = hashOperations.values("people");

        System.out.println(keys);
        System.out.println(values);

    }

    /**
     * 测试有序集合
     */
    @Test
    public void testZSet(){
        //zadd zrange zincrby zrem
        ZSetOperations zSetOperations = redisTemplate.opsForZSet();
        zSetOperations.add("zset1","a",10);
        zSetOperations.add("zset1","b",10.1);
        zSetOperations.add("zset1","c",10.2);
        zSetOperations.add("zset1","d",10.3);

        Set zset1 = zSetOperations.range("zset1", 0, -1);

        System.out.println(zset1);

        zSetOperations.incrementScore("zset1","c",1);

        Set zset2 = zSetOperations.range("zset1", 0, -1);

        System.out.println(zset2);

        zSetOperations.remove("zset1","b");

        Set zset3 = zSetOperations.range("zset1", 0, -1);

        System.out.println(zset3);

    }

    /**
     * 测试集合
     */
    @Test
    public void testSet(){
        //SADD SMEMBERS SCARD sinter sunion srem
        SetOperations setOperations = redisTemplate.opsForSet();
        setOperations.add("set1","a","b","c");


        setOperations.add("set2","d","c","b");

        System.out.println(setOperations.members("set1"));
        System.out.println(setOperations.members("set2"));

        System.out.println(setOperations.size("set1"));
        System.out.println(setOperations.size("set2"));

        System.out.println(setOperations.intersect("set1","set2"));

        System.out.println(setOperations.union("set1","set2"));

        setOperations.remove("set1","b");
        setOperations.remove("set2","c");

        System.out.println(setOperations.members("set1"));
        System.out.println(setOperations.members("set2"));
    }

}
