import { ElasticClient, createModel, defineSchema, t } from "./elastic";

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

async function run() {
  await Post.createIndex({ ifNotExists: true });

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

  await Post.update({
    where: { id: created.id },
    data: { views: 20 }
  });

  const many = await Post.findMany({
    where: {
      author: "duyvo",
      views: { gte: 10 },
      OR: [{ title: { contains: "ORM" } }, { content: { contains: "typed" } }]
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

  const one = await Post.findUnique({ where: { id: created.id } });

  await Post.delete({ where: { id: created.id } });

  console.log({
    created,
    one,
    many,
    raw
  });
}

run().catch((error) => {
  console.error(error);
  const runtime = globalThis as { process?: { exitCode?: number } };
  if (runtime.process) {
    runtime.process.exitCode = 1;
  }
});
