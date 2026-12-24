import { createHmac, timingSafeEqual } from "node:crypto";
import { defineHandler } from "nitro";
import {
  deleteCookie,
  getCookie,
  getRequestProtocol,
  redirect,
  setCookie,
  type H3Event,
} from "nitro/h3";

// Optional lock: with SUMI_PASSWORD set, everything but the static files needs this cookie.
// shortcut: login attempts aren't limited; add a limit per address if people pick weak passwords.
const COOKIE = "sumi";
const MAX_AGE = 400 * 24 * 3600; // the longest browsers allow

/** What the cookie holds. It follows from the password, so changing that logs everyone out. */
const sign = (password: string) =>
  createHmac("sha256", password).update("sumi session").digest("base64url");

function same(a: string, b: string) {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}

const remember = (event: H3Event, session: string) =>
  setCookie(event, COOKIE, session, {
    httpOnly: true,
    sameSite: "lax",
    secure: getRequestProtocol(event) === "https",
    path: "/",
    maxAge: MAX_AGE,
  });

export default defineHandler(async (event) => {
  const password = process.env.SUMI_PASSWORD;
  if (!password) return;
  const { method, headers } = event.req;
  const { pathname, search } = event.url;
  const session = sign(password);

  if (method === "POST" && pathname === "/logout") {
    deleteCookie(event, COOKIE, { path: "/" });
    return redirect("/", 303);
  }
  // Only the login page posts forms; the app sends JSON.
  if (
    method === "POST" &&
    headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")
  ) {
    const typed = (await event.req.formData()).get("password");
    if (!same(sign(String(typed)), session)) return loginPage("Wrong password");
    remember(event, session);
    // One leading slash: "//host" would lead to another site.
    return redirect(pathname.replace(/^\/+/, "/") + search, 303);
  }

  const page = method === "GET" && Boolean(headers.get("accept")?.includes("text/html"));
  if (same(getCookie(event, COOKIE) ?? "", session)) {
    if (page) remember(event, session); // starts the 400 days again
    return;
  }
  // The build prerenders the empty shell through this server. It is a public file anyway.
  if (method === "GET" && pathname === "/" && headers.get("x-tss_shell") === "true") return;
  if (page) return loginPage();
  return new Response("This Sumi is locked. Reload and enter the password.", {
    status: 401,
    headers: { "cache-control": "no-store" },
  });
});

/** Loaded on demand, so an open or logged-in request never pays for rendering it. */
const loginPage = async (error?: string) =>
  new Response((await import("./login-page")).loginHtml(error), {
    status: 401,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
