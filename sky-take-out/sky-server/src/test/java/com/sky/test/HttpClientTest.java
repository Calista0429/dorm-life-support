package com.sky.test;

import com.github.pagehelper.Constant;
import com.google.gson.JsonObject;
import com.sky.constant.PasswordConstant;
import org.apache.http.HttpEntity;
import org.apache.http.client.methods.CloseableHttpResponse;
import org.apache.http.client.methods.HttpGet;
import org.apache.http.client.methods.HttpPost;
import org.apache.http.entity.StringEntity;
import org.apache.http.impl.client.CloseableHttpClient;
import org.apache.http.impl.client.HttpClients;
import org.apache.http.util.EntityUtils;
import org.json.JSONObject;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

import javax.swing.text.html.parser.Entity;
import java.io.IOException;

@SpringBootTest
public class HttpClientTest {

    @Test
    public void testGet() throws Exception {

        //创建httpclient对象
        CloseableHttpClient httpclient = HttpClients.createDefault();

        //创建请求对象
        HttpGet httpGet = new HttpGet("http://127.0.0.1:8080/user/shop/status");


        //发送请求
        CloseableHttpResponse response = httpclient.execute(httpGet);

        //获得状态码
        int statusCode = response.getStatusLine().getStatusCode();
        System.out.println(statusCode);

        //获得请求实体
        HttpEntity entity = response.getEntity();
        String data = EntityUtils.toString(entity);
        System.out.println(data);

        //关闭资源
        response.close();
        httpclient.close();

    }

    @Test
    public void testPost() throws Exception {

        //创建httpclient对象
        CloseableHttpClient httpclient = HttpClients.createDefault();

        //创建请求体
        HttpPost httpPost = new HttpPost("http://127.0.0.1:8080/admin/employee/login");

        //设置请求参数
        JSONObject jsonObject = new JSONObject();
        jsonObject.put("username", "admin");
        jsonObject.put("password", PasswordConstant.DEFAULT_PASSWORD);
        StringEntity entity = new StringEntity(jsonObject.toString());

        //设置请求数据和编码格式
        entity.setContentEncoding("UTF-8");
        entity.setContentType("application/json");
        httpPost.setEntity(entity);

        //发送请求
        CloseableHttpResponse response = httpclient.execute(httpPost);
        int statusCode = response.getStatusLine().getStatusCode();
        System.out.println(statusCode);

        HttpEntity entity1 = response.getEntity();
        String data = EntityUtils.toString(entity1);
        System.out.println(data);

        //关闭资源
        response.close();
        httpclient.close();
    }
}
