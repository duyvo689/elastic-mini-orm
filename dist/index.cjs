"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/elastic/index.ts
var index_exports = {};
__export(index_exports, {
  ElasticClient: () => ElasticClient,
  createMappings: () => createMappings,
  createModel: () => createModel,
  date: () => date,
  defineSchema: () => defineSchema,
  t: () => t
});
module.exports = __toCommonJS(index_exports);

// src/elastic/client.ts
var toBase64 = (value) => {
  const runtime = globalThis;
  if (typeof runtime.btoa === "function") {
    return runtime.btoa(value);
  }
  if (runtime.Buffer) {
    return runtime.Buffer.from(value, "utf-8").toString("base64");
  }
  throw new Error("Base64 encoder is not available in this runtime.");
};
var ElasticClient = class {
  node;
  headers;
  constructor(options) {
    this.node = options.node.replace(/\/+$/, "");
    this.headers = {
      "Content-Type": "application/json",
      ...options.headers ?? {}
    };
    if (options.apiKey) {
      this.headers.Authorization = `ApiKey ${options.apiKey}`;
    } else if (options.username && options.password) {
      const token = toBase64(`${options.username}:${options.password}`);
      this.headers.Authorization = `Basic ${token}`;
    }
  }
  async request(method, path, body, params) {
    const url = new URL(`${this.node}${path}`);
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        url.searchParams.set(key, String(value));
      }
    }
    const init = {
      method,
      headers: this.headers
    };
    if (body !== void 0) {
      init.body = JSON.stringify(body);
    }
    const response = await fetch(url.toString(), init);
    const responseText = await response.text();
    const data = responseText ? JSON.parse(responseText) : void 0;
    if (!response.ok) {
      const reason = typeof data === "object" && data !== null && "error" in data ? JSON.stringify(data.error) : response.statusText;
      throw new Error(`Elasticsearch request failed (${response.status}): ${reason}`);
    }
    return data;
  }
  async createIndex(index, body) {
    return this.request("PUT", `/${encodeURIComponent(index)}`, body);
  }
  async deleteIndex(index) {
    return this.request("DELETE", `/${encodeURIComponent(index)}`);
  }
  async indexExists(index) {
    const url = `${this.node}/${encodeURIComponent(index)}`;
    const response = await fetch(url, {
      method: "HEAD",
      headers: this.headers
    });
    return response.ok;
  }
  async indexDocument(index, document, options) {
    const hasId = typeof options?.id === "string" && options.id.length > 0;
    const path = hasId ? `/${encodeURIComponent(index)}/_doc/${encodeURIComponent(options.id)}` : `/${encodeURIComponent(index)}/_doc`;
    const method = hasId ? "PUT" : "POST";
    return this.request(method, path, document, {
      refresh: options?.refresh ?? "wait_for"
    });
  }
  async updateDocument(index, id, partial, refresh = "wait_for") {
    return this.request(
      "POST",
      `/${encodeURIComponent(index)}/_update/${encodeURIComponent(id)}`,
      { doc: partial },
      { refresh }
    );
  }
  async deleteDocument(index, id, refresh = "wait_for") {
    return this.request("DELETE", `/${encodeURIComponent(index)}/_doc/${encodeURIComponent(id)}`, void 0, {
      refresh
    });
  }
  async getDocument(index, id) {
    return this.request("GET", `/${encodeURIComponent(index)}/_doc/${encodeURIComponent(id)}`);
  }
  async search(index, body, params) {
    return this.request("POST", `/${encodeURIComponent(index)}/_search`, body, params);
  }
};

// src/elastic/schema.ts
var defineField = (type) => (options = {}) => ({
  type,
  ...options
});
var t = {
  keyword: defineField("keyword"),
  text: defineField("text"),
  integer: defineField("integer"),
  float: defineField("float"),
  boolean: defineField("boolean"),
  date: defineField("date")
};
var defineSchema = (schema) => schema;
var createMappings = (schema) => {
  const properties = Object.entries(schema.fields).reduce(
    (acc, [fieldName, fieldDef]) => {
      const mapping = { type: fieldDef.type };
      if (fieldDef.analyzer) mapping.analyzer = fieldDef.analyzer;
      if (typeof fieldDef.index === "boolean") mapping.index = fieldDef.index;
      acc[fieldName] = mapping;
      return acc;
    },
    {}
  );
  return {
    mappings: {
      properties
    }
  };
};

// src/elastic/model.ts
var normalizeDateInput = (value) => value instanceof Date ? value.toISOString() : value;
var serializeDocument = (doc) => {
  const output = {};
  for (const [key, value] of Object.entries(doc)) {
    if (value instanceof Date) {
      output[key] = value.toISOString();
      continue;
    }
    output[key] = value;
  }
  return output;
};
var hydrateDocument = (fields, source) => {
  const output = {};
  for (const [fieldName, value] of Object.entries(source)) {
    const field = fields[fieldName];
    if (!field) {
      output[fieldName] = value;
      continue;
    }
    if (field.type === "date" && typeof value === "string") {
      output[fieldName] = new Date(value);
      continue;
    }
    output[fieldName] = value;
  }
  return output;
};
var asArray = (value) => {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
};
var ensureObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
var isStringFilter = (value) => ensureObject(value);
var escapeWildcard = (value) => value.replace(/[\\*?]/g, (m) => `\\${m}`);
var termFieldName = (fieldName, fieldDef) => fieldDef?.type === "text" ? `${fieldName}.keyword` : fieldName;
var buildFieldClauses = (fieldName, fieldValue, fieldDef) => {
  const targetField = termFieldName(fieldName, fieldDef);
  const positive = [];
  const negative = [];
  if (!ensureObject(fieldValue) || fieldValue instanceof Date) {
    const value = fieldValue instanceof Date ? fieldValue.toISOString() : fieldValue;
    positive.push({ term: { [targetField]: value } });
    return { positive, negative };
  }
  if ("equals" in fieldValue) {
    const raw = fieldValue.equals;
    const value = raw instanceof Date ? raw.toISOString() : raw;
    positive.push({ term: { [targetField]: value } });
  }
  if ("contains" in fieldValue && typeof fieldValue.contains === "string") {
    positive.push({ wildcard: { [fieldName]: `*${escapeWildcard(fieldValue.contains)}*` } });
  }
  if ("startsWith" in fieldValue && typeof fieldValue.startsWith === "string") {
    positive.push({ wildcard: { [fieldName]: `${escapeWildcard(fieldValue.startsWith)}*` } });
  }
  if ("endsWith" in fieldValue && typeof fieldValue.endsWith === "string") {
    positive.push({ wildcard: { [fieldName]: `*${escapeWildcard(fieldValue.endsWith)}` } });
  }
  if ("in" in fieldValue && Array.isArray(fieldValue.in) && fieldValue.in.length > 0) {
    const values = fieldValue.in.map((item) => item instanceof Date ? item.toISOString() : item);
    positive.push({ terms: { [targetField]: values } });
  }
  if ("notIn" in fieldValue && Array.isArray(fieldValue.notIn) && fieldValue.notIn.length > 0) {
    negative.push({ terms: { [targetField]: fieldValue.notIn } });
  }
  const range = {};
  if ("gt" in fieldValue && fieldValue.gt !== void 0) {
    range.gt = fieldValue.gt instanceof Date ? fieldValue.gt.toISOString() : fieldValue.gt;
  }
  if ("gte" in fieldValue && fieldValue.gte !== void 0) {
    range.gte = fieldValue.gte instanceof Date ? fieldValue.gte.toISOString() : fieldValue.gte;
  }
  if ("lt" in fieldValue && fieldValue.lt !== void 0) {
    range.lt = fieldValue.lt instanceof Date ? fieldValue.lt.toISOString() : fieldValue.lt;
  }
  if ("lte" in fieldValue && fieldValue.lte !== void 0) {
    range.lte = fieldValue.lte instanceof Date ? fieldValue.lte.toISOString() : fieldValue.lte;
  }
  if (Object.keys(range).length > 0) {
    positive.push({ range: { [fieldName]: range } });
  }
  return { positive, negative };
};
var buildWhereQuery = (where, fields) => {
  if (!where || Object.keys(where).length === 0) {
    return { match_all: {} };
  }
  const must = [];
  const should = [];
  const mustNot = [];
  for (const [key, value] of Object.entries(where)) {
    if (value === void 0) continue;
    if (key === "AND" && Array.isArray(value)) {
      for (const item of value) {
        must.push(buildWhereQuery(item, fields));
      }
      continue;
    }
    if (key === "OR" && Array.isArray(value)) {
      for (const item of value) {
        should.push(buildWhereQuery(item, fields));
      }
      continue;
    }
    if (key === "NOT" && Array.isArray(value)) {
      for (const item of value) {
        mustNot.push(buildWhereQuery(item, fields));
      }
      continue;
    }
    if (key === "id") {
      if (typeof value === "string") {
        must.push({ ids: { values: [value] } });
      } else if (isStringFilter(value)) {
        if (value.equals) must.push({ ids: { values: [value.equals] } });
        if (value.in && value.in.length > 0) must.push({ ids: { values: value.in } });
        if (value.notIn && value.notIn.length > 0) mustNot.push({ ids: { values: value.notIn } });
      }
      continue;
    }
    const fieldDef = fields[key];
    const { positive, negative } = buildFieldClauses(key, value, fieldDef);
    must.push(...positive);
    mustNot.push(...negative);
  }
  const boolQuery = {};
  if (must.length > 0) boolQuery.must = must;
  if (mustNot.length > 0) boolQuery.must_not = mustNot;
  if (should.length > 0) {
    boolQuery.should = should;
    boolQuery.minimum_should_match = 1;
  }
  if (Object.keys(boolQuery).length === 0) {
    return { match_all: {} };
  }
  return { bool: boolQuery };
};
var buildSort = (orderBy) => {
  if (!orderBy) return void 0;
  const sortEntries = asArray(orderBy).flatMap(
    (sortItem) => Object.entries(sortItem).map(([field, order]) => ({ [field]: { order } }))
  );
  return sortEntries.length > 0 ? sortEntries : void 0;
};
var getTotalHits = (total) => typeof total === "number" ? total : total.value;
var createModel = (client, schema) => {
  return {
    async createIndex(options) {
      const ifNotExists = options?.ifNotExists ?? true;
      const recreate = options?.recreate ?? false;
      const exists = await client.indexExists(schema.index);
      if (exists && recreate) {
        await client.deleteIndex(schema.index);
      }
      if (exists && ifNotExists && !recreate) {
        return;
      }
      const mappingPayload = createMappings(schema);
      const createIndexBody = {
        mappings: mappingPayload.mappings
      };
      if (schema.settings) {
        createIndexBody.settings = schema.settings;
      }
      await client.createIndex(schema.index, createIndexBody);
    },
    async create(args) {
      const payload = serializeDocument(args.data);
      const indexOptions = {
        refresh: args.refresh ?? "wait_for"
      };
      if (args.id) {
        indexOptions.id = args.id;
      }
      const response = await client.indexDocument(schema.index, payload, indexOptions);
      const id = response._id ?? args.id;
      return {
        ...args.data,
        id
      };
    },
    async index(args) {
      return this.create(args);
    },
    async update(args) {
      const partial = serializeDocument(args.data);
      await client.updateDocument(schema.index, args.where.id, partial, args.refresh);
      const updated = await this.findUnique({ where: { id: args.where.id } });
      if (!updated) {
        throw new Error(`Document not found after update: ${args.where.id}`);
      }
      return updated;
    },
    async delete(args) {
      await client.deleteDocument(schema.index, args.where.id, args.refresh);
      return { id: args.where.id };
    },
    async findUnique(args) {
      const result = await client.getDocument(schema.index, args.where.id);
      if (!result.found || !result._source) {
        return null;
      }
      const hydrated = hydrateDocument(schema.fields, result._source);
      return {
        ...hydrated,
        id: result._id
      };
    },
    async findMany(args) {
      const query = buildWhereQuery(args?.where, schema.fields);
      const body = {
        query
      };
      if (typeof args?.take === "number") body.size = args.take;
      if (typeof args?.skip === "number") body.from = args.skip;
      const sort = buildSort(args?.orderBy);
      if (sort) body.sort = sort;
      const response = await client.search(schema.index, body);
      return response.hits.hits.map((hit) => ({
        ...hydrateDocument(schema.fields, hit._source),
        id: hit._id
      }));
    },
    async search(args) {
      const body = {
        query: args.query
      };
      if (typeof args.take === "number") body.size = args.take;
      if (typeof args.skip === "number") body.from = args.skip;
      if (args.sort) body.sort = args.sort;
      const response = await client.search(schema.index, body);
      return {
        took: response.took,
        total: getTotalHits(response.hits.total),
        hits: response.hits.hits.map((hit) => ({
          id: hit._id,
          score: hit._score,
          source: hydrateDocument(schema.fields, hit._source)
        }))
      };
    }
  };
};
var date = normalizeDateInput;
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  ElasticClient,
  createMappings,
  createModel,
  date,
  defineSchema,
  t
});
//# sourceMappingURL=index.cjs.map