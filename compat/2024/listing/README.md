# 源码清单兼容修订版

兼容截止日为 2024-05-31。本目录是后续重构版本，提交日期以 Git 记录为准。行号索引对应配套 PDF。

edge   截止 2024-05-31  22 页  1294 行
沿用上版的 GPT-4o、Supabase 匿名密钥、分区日期参数、LangChain 消息与鉴权修订。本轮新增 npm 依赖锁定。进入 edge 后运行 npm ci --legacy-peer-deps --ignore-scripts。当前 Deno 类型检查使用 --node-modules-dir=manual --no-lock，11 个文件通过。
