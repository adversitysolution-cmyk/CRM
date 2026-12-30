import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { postToPinnedAddress } from "@/lib/webhook-url";

let server: Server;
let port: number;
const received: { host?: string; body: string }[] = [];

beforeAll(async () => {
  server = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      received.push({ host: req.headers.host, body });
      res.writeHead(200);
      res.end("ok");
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  port = (server.address() as AddressInfo).port;
});

afterAll(() => {
  server.close();
});

describe("pinned webhook delivery", () => {
  it("connects to the approved address even when the hostname resolves elsewhere", async () => {
    const result = await postToPinnedAddress({
      url: `http://hooks.example.invalid:${port}/in`,
      address: "127.0.0.1",
      body: '{"event":"lead"}',
      headers: { "Content-Type": "application/json" },
      timeoutMs: 5000,
    });
    expect(result.status).toBe(200);
    expect(received.at(-1)?.body).toBe('{"event":"lead"}');
    expect(received.at(-1)?.host).toBe(`hooks.example.invalid:${port}`);
  });
});
