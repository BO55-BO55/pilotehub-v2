/**
 * A fake Supabase for the student-accounts browser tests: Auth (sign-up with e-mail confirmation,
 * sign-in, sessions, password reset) and the `profiles` table, answered inside the `next start`
 * process (`NODE_OPTIONS=--require <this file>`), for the build made by scripts/build-accounts-e2e.mjs,
 * whose Supabase URL is http://supabase.fixture.test. Catalogue reads (/rest/v1/…) go to
 * ./supabase-fixture.cjs (the real taxonomy and curriculum rows).
 *
 * SAFETY: nothing here can reach a real project. Requests to any *.supabase.co host are refused with
 * an error, and the fake host does not exist on the network.
 *
 * Rules applied like the real database (supabase/migrations/…_profiles.sql and
 * …_student_school_choice.sql): a profile is created with every new user, a user reads and updates
 * only their own profile (RLS), only the granted columns change, a suspended account changes nothing,
 * and a section must belong to the profile's grade (grade_sections) or the update fails with 23514.
 *
 * E-mails are not sent: each link is appended to the JSON file named by ACCOUNTS_FIXTURE_OUTBOX, where
 * the test reads it. Links use the token-hash style of docs/accounts.md (…/auth/confirm?token_hash=…).
 */

/* eslint-disable @typescript-eslint/no-require-imports */
require("./supabase-fixture.cjs");
const crypto = require("node:crypto");
const fs = require("node:fs");
/* eslint-enable @typescript-eslint/no-require-imports */

const HOST = "supabase.fixture.test";
// Any valid base64url segment: supabase-js decodes the token, then verifies it by asking /auth/v1/user (HS256).
const SIGNATURE = Buffer.from("fixture-signature").toString("base64url");
const OUTBOX = process.env.ACCOUNTS_FIXTURE_OUTBOX;

const users = new Map(); // id → { id, email, password, confirmed, created_at }
const profiles = new Map(); // id → { id, grade_id, section_id, status, locale, display_name }
const emailTokens = new Map(); // token_hash → { type, userId }
const refreshTokens = new Map(); // refresh_token → userId

const catalogueFetch = globalThis.fetch;

function json(status, body) {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}
function authError(status, code, message) {
  return json(status, { code: status, error_code: code, msg: message });
}
const base64url = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");

function accessToken(user) {
  const now = Math.floor(Date.now() / 1000);
  const claims = { sub: user.id, email: user.email, role: "authenticated", aud: "authenticated", iat: now, exp: now + 3600, session_id: crypto.randomUUID() };
  return `${base64url({ alg: "HS256", typ: "JWT" })}.${base64url(claims)}.${SIGNATURE}`;
}

/** The user a request acts as: a valid fixture access token, else nobody (the publishable key = anon). */
function caller(headers) {
  const token = (headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const [, payload, signature] = token.split(".");
  if (signature !== SIGNATURE || !payload) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (claims.exp * 1000 < Date.now()) return null;
    return users.get(claims.sub) ?? null;
  } catch {
    return null;
  }
}

function userJson(user) {
  return {
    id: user.id,
    aud: "authenticated",
    role: "authenticated",
    email: user.email,
    email_confirmed_at: user.confirmed ? user.created_at : null,
    phone: "",
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: {},
    identities: [],
    created_at: user.created_at,
    updated_at: user.created_at,
  };
}

function session(user) {
  const refresh = crypto.randomBytes(16).toString("hex");
  refreshTokens.set(refresh, user.id);
  return {
    access_token: accessToken(user),
    token_type: "bearer",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: refresh,
    user: userJson(user),
  };
}

function mail(type, user, redirectTo) {
  const tokenHash = crypto.randomBytes(16).toString("hex");
  emailTokens.set(tokenHash, { type, userId: user.id });
  const link = new URL(redirectTo);
  link.searchParams.set("token_hash", tokenHash);
  link.searchParams.set("type", type);
  if (!OUTBOX) return;
  const sent = fs.existsSync(OUTBOX) ? JSON.parse(fs.readFileSync(OUTBOX, "utf8")) : [];
  sent.push({ type, email: user.email, link: link.href });
  fs.writeFileSync(OUTBOX, JSON.stringify(sent, null, 2));
}

const byEmail = (email) => [...users.values()].find((user) => user.email === String(email ?? "").toLowerCase());

function handleAuth(url, method, headers, body) {
  const route = url.pathname.slice("/auth/v1".length);
  if (route === "/signup" && method === "POST") {
    const existing = byEmail(body.email);
    // Like Supabase with e-mail confirmation on: an existing address gets the same answer and no e-mail.
    if (existing) return json(200, userJson({ ...existing, id: crypto.randomUUID(), confirmed: false }));
    const user = { id: crypto.randomUUID(), email: String(body.email).toLowerCase(), password: body.password, confirmed: false, created_at: new Date().toISOString() };
    users.set(user.id, user);
    profiles.set(user.id, { id: user.id, grade_id: null, section_id: null, status: "active", locale: "en", display_name: "" }); // on_auth_user_created
    mail("signup", user, url.searchParams.get("redirect_to"));
    return json(200, userJson(user));
  }
  if (route === "/token" && method === "POST") {
    const grant = url.searchParams.get("grant_type");
    if (grant === "password") {
      const user = byEmail(body.email);
      if (!user || user.password !== body.password) return authError(400, "invalid_credentials", "Invalid login credentials");
      if (!user.confirmed) return authError(400, "email_not_confirmed", "Email not confirmed");
      return json(200, session(user));
    }
    if (grant === "refresh_token") {
      const userId = refreshTokens.get(body.refresh_token);
      if (!userId) return authError(400, "refresh_token_not_found", "Invalid Refresh Token");
      refreshTokens.delete(body.refresh_token);
      return json(200, session(users.get(userId)));
    }
  }
  if (route === "/verify" && method === "POST") {
    const entry = emailTokens.get(body.token_hash);
    if (!entry || entry.type !== body.type) return authError(403, "otp_expired", "Email link is invalid or has expired");
    emailTokens.delete(body.token_hash);
    const user = users.get(entry.userId);
    user.confirmed = true;
    return json(200, session(user));
  }
  if (route === "/user") {
    const user = caller(headers);
    if (!user) return authError(401, "bad_jwt", "invalid JWT");
    if (method === "GET") return json(200, userJson(user));
    if (method === "PUT") {
      if (typeof body.password === "string") {
        if (body.password === user.password) return authError(422, "same_password", "New password should be different from the old password.");
        user.password = body.password;
      }
      return json(200, userJson(user));
    }
  }
  if (route === "/logout") return new Response(null, { status: 204 });
  if (route === "/recover" && method === "POST") {
    const user = byEmail(body.email);
    if (user) mail("recovery", user, url.searchParams.get("redirect_to"));
    return json(200, {});
  }
  if (route === "/.well-known/jwks.json") return json(200, { keys: [] });
  return authError(404, "not_found", `the fixture does not answer ${method} ${route}`);
}

const PROFILE_COLUMNS = ["id", "display_name", "grade_id", "section_id", "status", "locale"];
const UPDATABLE = ["display_name", "grade_id", "section_id", "locale"]; // the column grants

async function handleProfiles(url, method, headers, body) {
  const user = caller(headers);
  const idFilter = url.searchParams.get("id");
  const id = idFilter?.startsWith("eq.") ? idFilter.slice(3) : null;
  const columns = (url.searchParams.get("select") ?? "*").split(",").map((c) => c.trim());
  const project = (row) => Object.fromEntries((columns[0] === "*" ? PROFILE_COLUMNS : columns).map((c) => [c, row[c] ?? null]));

  if (!user) return json(401, { code: "42501", message: "permission denied for table profiles", details: null, hint: null });
  // RLS: "users read their own profile" / "active users update their own profile".
  const own = id === null || id === user.id ? profiles.get(user.id) : undefined;
  if (method === "GET") return json(200, own ? [project(own)] : []);
  if (method === "PATCH") {
    if (Object.keys(body).some((column) => !UPDATABLE.includes(column))) {
      return json(401, { code: "42501", message: "permission denied for table profiles", details: null, hint: null });
    }
    if (!own || own.status !== "active") return json(200, []);
    const next = { ...own, ...body };
    if (next.section_id !== null) {
      const response = await catalogueFetch(`http://${HOST}/rest/v1/grade_sections?select=grade_id,section_id`);
      const pairs = await response.json();
      if (!pairs.some((pair) => pair.grade_id === next.grade_id && pair.section_id === next.section_id)) {
        return json(400, { code: "23514", message: `section ${next.section_id} does not belong to grade ${next.grade_id}`, details: null, hint: null });
      }
    }
    profiles.set(user.id, next);
    return json(200, [project(next)]);
  }
  return json(405, { message: "the fixture does not insert or delete profiles" });
}

globalThis.fetch = async function accountsFixtureFetch(input, init) {
  const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  if (url.hostname.endsWith(".supabase.co")) {
    throw new Error(`accounts fixture: refusing to contact a real Supabase project (${url.host})`);
  }
  if (url.hostname !== HOST) return catalogueFetch(input, init);
  const headers = new Headers(init?.headers ?? (typeof input === "object" && "headers" in input ? input.headers : undefined));
  const method = String(init?.method ?? (typeof input === "object" && "method" in input ? input.method : "GET")).toUpperCase();
  const body = typeof init?.body === "string" && init.body ? JSON.parse(init.body) : {};
  if (url.pathname.startsWith("/auth/v1/")) return handleAuth(url, method, headers, body);
  if (url.pathname === "/rest/v1/profiles") return handleProfiles(url, method, headers, body);
  if (url.pathname.startsWith("/rest/v1/")) return catalogueFetch(input, init);
  return json(404, { message: "not part of the fixture" });
};
