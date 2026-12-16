// Shared helpers for the API tests. They talk to a running API (default http://localhost:4000) that has been
// seeded with `pnpm db:seed:demo`, so run them against a throw-away database, never a real one.
export const BASE = process.env.TEST_API_URL || "http://localhost:4000";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class Session {
  jar = {};
  cookie() {
    return Object.entries(this.jar).map(([k, v]) => `${k}=${v}`).join("; ");
  }
}

/** One request. Keeps cookies in `session`. Retries when the API says "too many requests". */
export async function api(session, method, path, body, opts = {}) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const headers = { ...(opts.headers || {}) };
    if (body !== undefined && !opts.raw && !headers["content-type"]) headers["content-type"] = "application/json";
    if (session?.cookie()) headers.cookie = session.cookie();
    const res = await fetch(BASE + path, {
      method,
      headers,
      body: body === undefined ? undefined : opts.raw ? body : JSON.stringify(body),
      redirect: "manual",
    });
    if (res.status === 429) {
      await sleep(10000);
      continue;
    }
    if (session) {
      for (const c of res.headers.getSetCookie?.() ?? []) {
        const [pair] = c.split(";");
        const i = pair.indexOf("=");
        const key = pair.slice(0, i);
        const value = pair.slice(i + 1);
        if (value === "" || /expires=thu, 01 jan 1970/i.test(c)) delete session.jar[key];
        else session.jar[key] = value;
      }
    }
    const type = res.headers.get("content-type") || "";
    const buf = Buffer.from(await res.arrayBuffer());
    let data = buf;
    if (type.includes("json")) {
      try {
        data = JSON.parse(buf.toString());
      } catch {
        data = buf.toString();
      }
    } else if (type.startsWith("text")) data = buf.toString();
    return { status: res.status, data, headers: res.headers, type };
  }
  return { status: 429, data: "throttled" };
}

export const message = (r) => (Array.isArray(r.data?.message) ? r.data.message.join("; ") : r.data?.message) || "";
export const rows = (x) => (Array.isArray(x) ? x : x?.items || x?.rows || x?.companies || []);

export async function login(email, password = "admin123") {
  const session = new Session();
  const res = await api(session, "POST", "/api/auth/login", { identifier: email, password });
  return { session, res };
}

export const uniq = () => Math.random().toString(36).slice(2, 8);
let pinCounter = Math.floor(Math.random() * 400000) + 100000;
export const nextPin = () => String(pinCounter++);

/** An admin session plus the ids most tests need (branch, department, cash method). */
export async function setup() {
  const { session: admin, res } = await login("admin@mphasis.com");
  if (res.status !== 200) throw new Error(`Cannot sign in as the demo admin (${res.status}). Is the API running on a seeded database at ${BASE}?`);
  const branchId = rows((await api(admin, "GET", "/api/organization/branches")).data)[0].id;
  const departmentId = rows((await api(admin, "GET", "/api/organization/departments")).data)[0].id;
  const methods = rows((await api(admin, "GET", "/api/payment-methods")).data);
  const cashId = (methods.find((m) => m.kind === "CASH") || methods[0]).id;
  return { admin, branchId, departmentId, cashId };
}

export async function makeMember(ctx, extra = {}) {
  const pin = nextPin();
  const r = await api(ctx.admin, "POST", "/api/members", {
    branchId: ctx.branchId,
    departmentId: ctx.departmentId,
    devicePin: pin,
    memberCode: "T" + pin,
    firstName: "Test",
    lastName: "Member" + uniq(),
    mobile: "05" + String(10000000 + Math.floor(Math.random() * 89999999)),
    ...extra,
  });
  if (r.status !== 201) throw new Error(`makeMember failed ${r.status} ${message(r)}`);
  return r.data;
}

export async function makePlan(ctx, extra = {}) {
  const r = await api(ctx.admin, "POST", "/api/plans", {
    name: "Plan " + uniq(),
    durationValue: 1,
    durationUnit: "MONTH",
    price: "300.00",
    ...extra,
  });
  if (r.status !== 201) throw new Error(`makePlan failed ${r.status} ${message(r)}`);
  return r.data;
}
