# @duyvo1122/elastic-mini-orm

Mini ORM cho Elasticsearch với TypeScript, API kiểu Prisma-like:

- Typed schema
- Create index từ mapping
- Create/update/delete document
- `findUnique`, `findMany`
- Raw search với Elasticsearch Query DSL

## Installation

```bash
npm i @duyvo1122/elastic-mini-orm
```

Yêu cầu:

- Node.js >= 18
- Elasticsearch >= 8

## Quick Start

```ts
import { ElasticClient, createModel, defineSchema, t } from "@duyvo1122/elastic-mini-orm";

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

const client = new ElasticClient({
  node: "http://localhost:9200"
});

const Post = createModel(client, postSchema);

async function main() {
  await Post.createIndex({ ifNotExists: true });

  const created = await Post.create({
    id: "post-1",
    data: {
      title: "Mini ORM for Elasticsearch",
      content: "Typed schema and model API",
      author: "duyvo",
      views: 10,
      published: true,
      createdAt: new Date()
    }
  });

  await Post.update({
    where: { id: created.id },
    data: { views: 20 }
  });

  const one = await Post.findUnique({
    where: { id: created.id }
  });

  const many = await Post.findMany({
    where: {
      author: "duyvo",
      views: { gte: 10 },
      OR: [{ title: { contains: "ORM" } }, { content: { contains: "Typed" } }]
    },
    take: 10,
    orderBy: [{ views: "desc" }]
  });

  const raw = await Post.search({
    query: {
      match: {
        title: "Elasticsearch"
      }
    },
    take: 5
  });

  await Post.delete({
    where: { id: created.id }
  });

  console.log({ one, many, raw });
}

main();
```

## API

### `ElasticClient`

```ts
new ElasticClient({
  node: "http://localhost:9200",
  apiKey: "...",
  username: "...",
  password: "...",
  headers: {}
});
```

### `defineSchema`

```ts
const userSchema = defineSchema({
  index: "users",
  fields: {
    email: t.keyword(),
    fullName: t.text(),
    age: t.integer(),
    isActive: t.boolean(),
    createdAt: t.date()
  }
});
```

Field types:

- `t.keyword()`
- `t.text()`
- `t.integer()`
- `t.float()`
- `t.boolean()`
- `t.date()`

### `createModel(client, schema)`

Methods:

- `createIndex({ ifNotExists?, recreate? })`
- `create({ id?, data, refresh? })`
- `index({ id?, data, refresh? })`
- `update({ where: { id }, data, refresh? })`
- `delete({ where: { id }, refresh? })`
- `findUnique({ where: { id } })`
- `findMany({ where?, take?, skip?, orderBy? })`
- `search({ query, take?, skip?, sort? })`
