import type { RefreshPolicy } from "./types";

export interface ElasticClientOptions {
  node: string;
  apiKey?: string;
  username?: string;
  password?: string;
  headers?: Record<string, string>;
}

type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD";

const toBase64 = (value: string): string => {
  const runtime = globalThis as {
    btoa?: (input: string) => string;
    Buffer?: { from(input: string, encoding?: string): { toString(encoding: string): string } };
  };

  if (typeof runtime.btoa === "function") {
    return runtime.btoa(value);
  }

  if (runtime.Buffer) {
    return runtime.Buffer.from(value, "utf-8").toString("base64");
  }

  throw new Error("Base64 encoder is not available in this runtime.");
};

export class ElasticClient {
  private readonly node: string;
  private readonly headers: Record<string, string>;

  constructor(options: ElasticClientOptions) {
    this.node = options.node.replace(/\/+$/, "");
    this.headers = {
      "Content-Type": "application/json",
      ...(options.headers ?? {})
    };

    if (options.apiKey) {
      this.headers.Authorization = `ApiKey ${options.apiKey}`;
    } else if (options.username && options.password) {
      const token = toBase64(`${options.username}:${options.password}`);
      this.headers.Authorization = `Basic ${token}`;
    }
  }

  async request<T = unknown>(
    method: HttpMethod,
    path: string,
    body?: unknown,
    params?: Record<string, string | number | boolean>
  ): Promise<T> {
    const url = new URL(`${this.node}${path}`);
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        url.searchParams.set(key, String(value));
      }
    }

    const init: RequestInit = {
      method,
      headers: this.headers
    };
    if (body !== undefined) {
      init.body = JSON.stringify(body);
    }

    const response = await fetch(url.toString(), init);

    const responseText = await response.text();
    const data = responseText ? (JSON.parse(responseText) as unknown) : undefined;

    if (!response.ok) {
      const reason =
        typeof data === "object" && data !== null && "error" in data
          ? JSON.stringify((data as { error: unknown }).error)
          : response.statusText;
      throw new Error(`Elasticsearch request failed (${response.status}): ${reason}`);
    }

    return data as T;
  }

  async createIndex(
    index: string,
    body: { settings?: Record<string, unknown>; mappings?: Record<string, unknown> }
  ) {
    return this.request("PUT", `/${encodeURIComponent(index)}`, body);
  }

  async deleteIndex(index: string) {
    return this.request("DELETE", `/${encodeURIComponent(index)}`);
  }

  async indexExists(index: string): Promise<boolean> {
    const url = `${this.node}/${encodeURIComponent(index)}`;
    const response = await fetch(url, {
      method: "HEAD",
      headers: this.headers
    });
    return response.ok;
  }

  async indexDocument<T extends Record<string, unknown>>(
    index: string,
    document: T,
    options?: { id?: string; refresh?: RefreshPolicy }
  ) {
    const hasId = typeof options?.id === "string" && options.id.length > 0;
    const path = hasId
      ? `/${encodeURIComponent(index)}/_doc/${encodeURIComponent(options.id as string)}`
      : `/${encodeURIComponent(index)}/_doc`;
    const method: HttpMethod = hasId ? "PUT" : "POST";
    return this.request(method, path, document, {
      refresh: options?.refresh ?? "wait_for"
    });
  }

  async updateDocument<T extends Record<string, unknown>>(
    index: string,
    id: string,
    partial: Partial<T>,
    refresh: RefreshPolicy = "wait_for"
  ) {
    return this.request(
      "POST",
      `/${encodeURIComponent(index)}/_update/${encodeURIComponent(id)}`,
      { doc: partial },
      { refresh }
    );
  }

  async deleteDocument(index: string, id: string, refresh: RefreshPolicy = "wait_for") {
    return this.request("DELETE", `/${encodeURIComponent(index)}/_doc/${encodeURIComponent(id)}`, undefined, {
      refresh
    });
  }

  async getDocument<T extends Record<string, unknown>>(index: string, id: string) {
    return this.request<{
      _id: string;
      found: boolean;
      _source?: T;
    }>("GET", `/${encodeURIComponent(index)}/_doc/${encodeURIComponent(id)}`);
  }

  async search<T extends Record<string, unknown>>(
    index: string,
    body: Record<string, unknown>,
    params?: Record<string, string | number | boolean>
  ) {
    return this.request<{
      took: number;
      hits: {
        total: number | { value: number; relation: string };
        hits: Array<{ _id: string; _score: number | null; _source: T }>;
      };
    }>("POST", `/${encodeURIComponent(index)}/_search`, body, params);
  }
}
