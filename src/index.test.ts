import { describe, it, expect, vi } from "vitest";
import worker from "./index";

describe("Cloudflare Worker", () => {
  it("handles CORS preflight requests", async () => {
    const request = new Request("http://localhost/api/contact", {
      method: "OPTIONS",
    });
    const response = await worker.fetch(request, {});

    expect(response.status).toBe(200);
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
  });

  it("handles contact form submission with empty body", async () => {
    const request = new Request("http://localhost/api/contact", {
      method: "POST",
      body: "",
      headers: {
        "Content-Type": "application/json"
      }
    });
    const response = await worker.fetch(request, {});

    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data.error).toBe("Empty request body");
  });

  it("handles contact form submission with invalid json", async () => {
    const request = new Request("http://localhost/api/contact", {
      method: "POST",
      body: "{ invalid json }",
      headers: {
        "Content-Type": "application/json"
      }
    });
    const response = await worker.fetch(request, {});

    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data.error).toBe("Invalid JSON in request body");
  });

  it("handles contact form submission with missing fields", async () => {
    const request = new Request("http://localhost/api/contact", {
      method: "POST",
      body: JSON.stringify({}),
      headers: {
        "Content-Type": "application/json"
      }
    });
    const response = await worker.fetch(request, {});

    expect(response.status).toBe(400);
    const data = await response.json();
    expect(data.error).toBe("Missing required fields: name, email, and message are required");
  });

  it("handles valid contact form submission", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "mock-id" }), { status: 200 }));

    const request = new Request("http://localhost/api/contact", {
      method: "POST",
      body: JSON.stringify({
        name: "Test User",
        email: "test@example.com",
        message: "This is a test message."
      }),
      headers: {
        "Content-Type": "application/json"
      }
    });
    const response = await worker.fetch(request, { RESEND_API_KEY: "mock-key" });

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.success).toBe(true);

    globalThis.fetch = originalFetch;
  });

  it("serves static assets", async () => {
      const mockEnv = {
          ASSETS: {
              fetch: vi.fn().mockResolvedValue(new Response("Asset Content", { status: 200 }))
          }
      };

      const request = new Request("http://localhost/some-asset.png");
      const response = await worker.fetch(request, mockEnv);

      expect(mockEnv.ASSETS.fetch).toHaveBeenCalledWith(request);
      expect(response.status).toBe(200);
      expect(await response.text()).toBe("Asset Content");
  });
});

describe("publishing isolation", () => {
  const token = "test-only-publishing-token";

  function publish(path: string, authorization?: string, slug = "articles.json") {
    return new Request(`http://localhost${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(authorization ? { Authorization: authorization } : {})
      },
      body: JSON.stringify({ title: "Test article", slug, content: "Test content" })
    });
  }

  it.each(["/api/publish", "/api/publish/"])("rejects anonymous writes on %s before reading the body", async (path) => {
    const request = publish(path);
    const readBody = vi.spyOn(request, "json");
    const kv = { get: vi.fn(), put: vi.fn() };
    const storage = { put: vi.fn(), index: vi.fn() };
    const response = await worker.fetch(request, {
      PUBLISH_API_TOKEN: token, ARTICLES: kv, MY_SEARCH: storage
    });

    expect(response.status).toBe(401);
    expect(readBody).not.toHaveBeenCalled();
    expect(kv.get).not.toHaveBeenCalled();
    expect(kv.put).not.toHaveBeenCalled();
    expect(storage.put).not.toHaveBeenCalled();
    expect(storage.index).not.toHaveBeenCalled();
  });

  it("allows unauthenticated publishing preflight without writes", async () => {
    const kv = { put: vi.fn() };
    const response = await worker.fetch(new Request("http://localhost/api/publish", {
      method: "OPTIONS"
    }), { ARTICLES: kv });
    expect(response.status).toBe(200);
    expect(response.headers.get("Access-Control-Allow-Headers")).toContain("Authorization");
    expect(kv.put).not.toHaveBeenCalled();
  });

  it.each([false, true])("requires authorization for form publishing (authorized: %s)", async (authorized) => {
    const kv = { get: vi.fn().mockResolvedValue(null), put: vi.fn() };
    const response = await worker.fetch(new Request("http://localhost/api/publish/", {
      method: "POST",
      headers: authorized ? { Authorization: `Bearer ${token}` } : {},
      body: new URLSearchParams({ slug: "form-article", content: "Form content" })
    }), { PUBLISH_API_TOKEN: token, ARTICLES: kv });
    expect(response.status).toBe(authorized ? 200 : 401);
    expect(kv.put).toHaveBeenCalledTimes(authorized ? 2 : 0);
    if (authorized) expect(kv.put.mock.calls[0][0]).toBe("article:form-article");
  });

  it.each([undefined, ""])("fails closed with an unconfigured publishing token (%s)", async (configuredToken) => {
    const kv = { get: vi.fn(), put: vi.fn() };
    const response = await worker.fetch(publish("/api/publish", `Bearer ${token}`), {
      PUBLISH_API_TOKEN: configuredToken, ARTICLES: kv
    });
    expect(response.status).toBe(503);
    expect(kv.put).not.toHaveBeenCalled();
  });

  it.each(["Bearer wrong-token", `Bearer ${token.slice(0, -1)}x`, "Basic wrong-token", "Bearer"])("rejects invalid authorization: %s", async (authorization) => {
    const kv = { get: vi.fn(), put: vi.fn() };
    const response = await worker.fetch(publish("/api/publish", authorization), {
      PUBLISH_API_TOKEN: token, ARTICLES: kv
    });
    expect(response.status).toBe(401);
    expect(kv.put).not.toHaveBeenCalled();
  });

  it.each(["articles.json", "articles_feed_index", "/articles/heat-pump-guide.html"])("isolates authenticated article writes for %s", async (slug) => {
    const originalFeed = JSON.stringify([{ title: "Existing", slug: "existing" }]);
    const values = new Map([["articles.json", originalFeed]]);
    const kv = {
      get: vi.fn(async (key: string) => values.get(key) || null),
      put: vi.fn(async (key: string, value: string) => { values.set(key, value); })
    };
    const storage = { put: vi.fn(), index: vi.fn() };
    const response = await worker.fetch(publish("/api/publish", `Bearer ${token}`, slug), {
      PUBLISH_API_TOKEN: token, ARTICLES: kv, ARTICLES_FEED: kv, MY_SEARCH: storage
    });

    expect(response.status).toBe(200);
    const result = await response.json();
    const cleanSlug = slug.replace(/^\/articles\//, "").replace(/\.html$/, "");
    expect(result.slug).toBe(cleanSlug);
    expect(values.get("articles.json")).toBe(originalFeed);
    expect(JSON.parse(values.get(`article:${cleanSlug}`)!).content).toBe("Test content");
    expect(kv.put.mock.calls.map(([key]) => key)).toEqual([
      `article:${cleanSlug}`, "articles_feed_index"
    ]);
    expect(JSON.parse(values.get("articles_feed_index")!)).toEqual([
      expect.objectContaining({ slug: `articles/${cleanSlug}`, title: "Test article" })
    ]);
    expect(storage.put).toHaveBeenCalled();
    expect(storage.index).toHaveBeenCalled();
  });
});

describe("homepage feed resilience", () => {
  const staticHtml = "<!doctype html><h1>Static homepage</h1><!--LATEST_ARTICLES-->";
  const invalidFeeds = [
    '{"slug":"articles.json","content":"overwritten"}',
    '"not an array"', '42', 'null', '{invalid json',
    '[null, {"date":"2026-01-01"}]',
    '[{"title":"Bad tags","tags":{}}]'
  ];

  for (const path of ["/", "/index.html"]) {
    it.each(invalidFeeds)(`serves the static homepage at ${path} with invalid feed %s`, async (stored) => {
      const env = {
        ARTICLES_FEED: { get: vi.fn().mockResolvedValue(stored) },
        ASSETS: { fetch: vi.fn(async (_request: Request) => new Response(staticHtml, { headers: { "Content-Type": "text/html" } })) }
      };
      const response = await worker.fetch(new Request(`http://localhost${path}`), env);
      expect(response.status).toBe(200);
      expect(await response.text()).toBe(staticHtml);
      expect(env.ASSETS.fetch.mock.calls[0][0].url).toBe("http://localhost/index.html");
    });
  }

  it("serves the static homepage when KV is unavailable", async () => {
    const env = {
      ARTICLES_FEED: { get: vi.fn().mockRejectedValue(new Error("KV unavailable")) },
      ASSETS: { fetch: vi.fn(async (_request: Request) => new Response(staticHtml)) }
    };
    const response = await worker.fetch(new Request("http://localhost/"), env);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(staticHtml);
  });

  it.each([null, "[]"])("retains the built-in articles when the feed is empty (%s)", async (stored) => {
    const env = {
      ARTICLES_FEED: { get: vi.fn().mockResolvedValue(stored) },
      ASSETS: { fetch: vi.fn(async (_request: Request) => new Response(staticHtml)) }
    };
    const response = await worker.fetch(new Request("http://localhost/"), env);
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("Raising BER from G to A");
  });

  it("still renders valid feed entries newest first", async () => {
    const env = {
      ARTICLES_FEED: { get: vi.fn().mockResolvedValue(JSON.stringify([
        { title: "Older article", slug: "older", date: "2026-01-01", tags: [] },
        { title: "Newer article", slug: "newer", date: "2026-12-01", tags: ["Retrofit"] }
      ])) },
      ASSETS: { fetch: vi.fn(async (_request: Request) => new Response(staticHtml)) }
    };
    const response = await worker.fetch(new Request("http://localhost/"), env);
    const html = await response.text();
    expect(response.status).toBe(200);
    expect(html.indexOf("Newer article")).toBeLessThan(html.indexOf("Older article"));
    expect(html).toContain('/articles/newer.html');
    expect(html).not.toContain("<!--LATEST_ARTICLES-->");
  });
});
