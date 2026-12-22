# 2024 技术栈兼容实验

目标环境日期为 2024-05-31（北京时间）。这是基于后续代码的回移实现，提交日期按实际操作记录。目录独立运行，仓库根目录的部署配置不变。timeline.json 列出按发布日期筛选的直接依赖，不包含传递依赖的历史锁定。

## 接口

从本目录启动 Supabase。edu_search 和 internal_search 支持 query、filter、topK、extK，internet_search 用 query 和 maxResults，kg_generate 接受 question 和 context。bigquery_search 以 date 指定 UTC 分区，以 query 匹配事件参与方，maxResults 限制返回量。网关接收邮箱密码或 x-api-key，每次向 Supabase 核验凭据。仅在可信环境中通过 HTTPS 传递，Base64 编码不能保护密码。

配置 SUPABASE_URL、SUPABASE_ANON_KEY，远程环境可使用 REMOTE_SUPABASE_URL 和 REMOTE_SUPABASE_ANON_KEY。按需设置 OPENAI_API_KEY、OPENAI_CHAT_MODEL、OPENAI_EMBEDDING_MODEL、PINECONE_API_KEY_US_EAST_1、PINECONE_INDEX_NAME、PINECONE_NAMESPACE_EDU、PINECONE_NAMESPACE_INTERNAL、OPENSEARCH_DOMAIN、OPENSEARCH_REGION、OPENSEARCH_EDU_INDEX_NAME、OPENSEARCH_INTERNAL_INDEX_NAME、BIGQUERY_KEY。不要提交本地密钥。

## 本地测试

使用 Deno 2 从本目录运行下列命令。首次解析依赖需要访问包仓库。冒烟测试拦截服务注册，不启动监听器，验证五个入口的预检、方法和鉴权响应，不调用真实云服务。

~~~sh
deno test --no-config --deny-net compatibility_test.ts
deno run --node-modules-dir=none --no-lock --allow-env --allow-read --allow-sys --deny-net smoke.mjs
~~~
