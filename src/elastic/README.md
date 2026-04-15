# Cách Dùng Mini ORM Elasticsearch

## 1) Import

```ts
import { ElasticClient, createModel, defineSchema, t } from "./src/elastic";
```

## 2) Khai báo schema typed

```ts
const postSchema = defineSchema({
  index: "posts",
  fields: {
    title: t.text(),
    content: t.text(),
    author: t.keyword(),
    views: t.integer(),
    published: t.boolean(),
    createdAt: t.date()
  }
});
```

## 3) Tạo client và model

```ts
const client = new ElasticClient({
  node: "http://localhost:9200"
});

const Post = createModel(client, postSchema);
```

## 4) Tạo index

```ts
await Post.createIndex({ ifNotExists: true });
```

## 5) Create document

```ts
const created = await Post.create({
  id: "post-1",
  data: {
    title: "Mini ORM for Elasticsearch",
    content: "Typed schema and model API.",
    author: "duyvo",
    views: 10,
    published: true,
    createdAt: new Date()
  }
});
```

## 6) Update document

```ts
await Post.update({
  where: { id: created.id },
  data: { views: 20 }
});
```

## 7) Delete document

```ts
await Post.delete({
  where: { id: created.id }
});
```

## 8) Lấy 1 document theo id

```ts
const one = await Post.findUnique({
  where: { id: "post-1" }
});
```

## 9) Query typed kiểu Prisma-like

```ts
const posts = await Post.findMany({
  where: {
    author: "duyvo",
    views: { gte: 10 },
    OR: [{ title: { contains: "ORM" } }, { content: { contains: "typed" } }]
  },
  take: 10,
  skip: 0,
  orderBy: [{ views: "desc" }]
});
```

## 10) Raw search Elasticsearch query DSL

```ts
const result = await Post.search({
  query: {
    match: {
      title: "Elasticsearch"
    }
  },
  take: 5
});
```

## 11) Chạy ví dụ có sẵn

File mẫu: `src/example.ts`

```bash
npx tsx src/example.ts
```

## 12) Chạy Elasticsearch bằng Docker

```bash
docker compose up -d
```
