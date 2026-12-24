import { afterEach, beforeEach, expect, test } from "bun:test";
import { H3 } from "nitro/h3";
import gate from "./gate";

const app = new H3().use(gate).all("/**", () => new Response("app"));
const html = { accept: "text/html" };
const login = (password: string, path = "/", headers = {}) =>
  app.request(path, { method: "POST", body: new URLSearchParams({ password }), headers });
const cookieOf = (r: Response) => r.headers.get("set-cookie")?.split(";")[0] ?? "";

const before = process.env.SUMI_PASSWORD;
beforeEach(() => void (process.env.SUMI_PASSWORD = "right"));
afterEach(() => {
  if (before === undefined) delete process.env.SUMI_PASSWORD;
  else process.env.SUMI_PASSWORD = before;
});

test("without a password everything is open", async () => {
  delete process.env.SUMI_PASSWORD;
  const r = await app.request("/", { headers: html });
  expect(await r.text()).toBe("app");
  expect(r.headers.get("set-cookie")).toBeNull();
});

test("locked: pages get the login form, everything else a plain message", async () => {
  const page = await app.request("/g/1", { headers: html });
  expect(page.status).toBe(401);
  expect(await page.text()).toContain('type="password"');
  for (const [path, method] of [
    ["/sync", "POST"],
    ["/sync/link", "POST"],
    ["/_serverFn/x", "POST"],
    ["/img/i/galleries/1/1.jpg", "GET"],
  ] as const) {
    const r = await app.request(path, { method });
    expect(r.status).toBe(401);
    expect(await r.text()).toStartWith("This Sumi is locked");
  }
});

test("the right password opens it, and each page load renews the session", async () => {
  const bad = await login("wrong");
  expect(bad.status).toBe(401);
  expect(bad.headers.get("set-cookie")).toBeNull();
  expect(await bad.text()).toContain("Wrong password");

  const ok = await login("right", "/search?q=a");
  expect(ok.status).toBe(303);
  expect(ok.headers.get("location")).toBe("/search?q=a");
  expect(ok.headers.get("set-cookie")).toMatch(/Max-Age=34560000/);
  expect(ok.headers.get("set-cookie")).toMatch(/HttpOnly/);

  const cookie = cookieOf(ok);
  const page = await app.request("/", { headers: { ...html, cookie } });
  expect(await page.text()).toBe("app");
  expect(cookieOf(page)).toBe(cookie);
  expect((await app.request("/sync", { method: "POST", headers: { cookie } })).status).toBe(200);
});

test("a changed cookie, or one from an old password, is refused", async () => {
  const cookie = cookieOf(await login("right"));
  expect((await app.request("/", { headers: { cookie: `${cookie}x` } })).status).toBe(401);
  expect((await app.request("/", { headers: { cookie: "sumi=" } })).status).toBe(401);
  process.env.SUMI_PASSWORD = "new";
  expect((await app.request("/", { headers: { cookie } })).status).toBe(401);
});

test("the cookie is Secure behind an HTTPS proxy only", async () => {
  expect((await login("right")).headers.get("set-cookie")).not.toMatch(/Secure/);
  const r = await login("right", "/", { "x-forwarded-proto": "https" });
  expect(r.headers.get("set-cookie")).toMatch(/Secure/);
});

test("login never leads to another site", async () => {
  const r = await login("right", "http://localhost//evil.com");
  expect(r.headers.get("location")).toBe("/evil.com");
});

test("logging out drops the cookie", async () => {
  const cookie = cookieOf(await login("right"));
  const r = await app.request("/logout", { method: "POST", headers: { cookie } });
  expect(r.status).toBe(303);
  expect(r.headers.get("set-cookie")).toMatch(/^sumi=;.*Max-Age=0/);
});

test("the build's shell request opens the shell and nothing else", async () => {
  const headers = { "x-tss_shell": "true" };
  expect((await app.request("/", { headers })).status).toBe(200);
  expect((await app.request("/img/i/x", { headers })).status).toBe(401);
  expect((await app.request("/sync", { method: "POST", headers })).status).toBe(401);
});
