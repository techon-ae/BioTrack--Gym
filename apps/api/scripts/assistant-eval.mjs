/* eslint-disable no-console -- this is a CLI tool that prints to the terminal */
/* global console, process, setTimeout, fetch */
// A set of real questions for the AI assistant, with the expected values read from the same API at the
// time of the run, so they stay right as the data changes.
//
//   EVAL_EMAIL=... EVAL_PASSWORD=... pnpm assistant:eval              ask the model
//   EVAL_EMAIL=... EVAL_PASSWORD=... pnpm assistant:eval --check      only read the expected values
//   ... pnpm assistant:eval --only holiday                            questions containing a word
//
// Asking uses the server's real model: it costs money, sends the answers' data to the provider and
// counts towards the account's daily limit. Run it by hand, never in CI. Use an account without
// two-step sign-in. Optional: EVAL_API (default http://localhost:4000/api), EVAL_TIME_ZONE.

const API = process.env.EVAL_API ?? "http://localhost:4000/api";
const ZONE = process.env.EVAL_TIME_ZONE ?? "Asia/Dubai";
/** The server allows 15 questions a minute. */
const PAUSE_MS = 4500;
const checkOnly = process.argv.includes("--check");
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1]?.toLowerCase() : null;

const { EVAL_EMAIL: email, EVAL_PASSWORD: password } = process.env;
if (!email || !password) {
  console.error("Set EVAL_EMAIL and EVAL_PASSWORD.");
  process.exit(2);
}

/** Thrown when a question does not apply to this account or this data. */
class Skip extends Error {}

let cookie = "";
async function get(path) {
  const response = await fetch(API + path, { headers: { Cookie: cookie } });
  if (response.status === 403) throw new Skip("this account has no access");
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return response.json();
}

async function signIn() {
  const response = await fetch(`${API}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: email, password }),
  });
  cookie = /access_token=[^;]+/.exec(response.headers.get("set-cookie") ?? "")?.[0] ?? "";
  if (!cookie) throw new Error(`Could not sign in (${response.status}). Check the password; two-step sign-in is not supported.`);
}

async function ask(question, history) {
  const response = await fetch(`${API}/assistant/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ question, history }),
  });
  const body = await response.text();
  if (!response.headers.get("content-type")?.startsWith("text/event-stream")) throw new Error(`${response.status}: ${body.slice(0, 200)}`);
  const events = body.split("\n").filter((l) => l.startsWith("data:")).map((l) => JSON.parse(l.slice(5)));
  const done = events.find((e) => e.type === "done");
  if (!done) throw new Error(events.find((e) => e.type === "error")?.message ?? "The answer was cut off.");
  return done.result;
}

const dateIn = (offsetDays) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(Date.now() + offsetDays * 86_400_000)
  );
const today = dateIn(0);
const yesterday = dateIn(-1);
const tomorrow = dateIn(1);
const monthStart = `${today.slice(0, 7)}-01`;

// Checks. Each returns null when the answer passes, else what was expected.
const lower = (s) => s.toLowerCase();
const mentions = (...values) => (r) => (values.some((v) => lower(r.answer).includes(lower(String(v)))) ? null : `one of: ${values.slice(0, 8).join(", ")}`);
const number = (n) => (r) => (new RegExp(`(?<![\\d.:])${n}(?![\\d.:])`).test(r.answer) ? null : `the number ${n}`);
const matches = (pattern) => (r) => (pattern.test(r.answer) ? null : `text like ${pattern}`);
const never = (pattern, what) => (r) => (pattern.test(r.answer) ? `not to contain ${what}` : null);
const button = (to) => (r) => (r.actions.some((a) => a.kind === "page" && a.to === to) ? null : `a button to ${to}`);
const all = (...checks) => (r) => checks.map((c) => c(r)).find(Boolean) ?? null;
const NONE = /\b(no ?one|nobody|none|no |not |0\b|holiday|weekend)/i;
const namesOr = (names) => (names.length ? mentions(...names) : matches(NONE));

const fullName = (e) => [e.firstName, e.lastName].filter(Boolean).join(" ");
const days = async (from, to, extra = "") => get(`/attendance?from=${from}&to=${to}&pageSize=100${extra}`);
const totals = async () => (await get(`/reports/summary_employee?from=${monthStart}&to=${today}&pageSize=200`)).rows;
const top = (rows, key) => {
  const value = Math.max(0, ...rows.map((r) => r[key]));
  return { value, names: rows.filter((r) => r[key] === value).map((r) => r.employee) };
};
const somebody = async () => {
  const page = await get("/employees?pageSize=100&status=ACTIVE");
  const person = page.items.find((e) => e.devicePin && fullName(e).length > 3);
  if (!person) throw new Skip("no suitable employee");
  return person;
};
const globalRules = async () => {
  const list = await get("/rules");
  return get(`/rules/${list.find((r) => r.scope === "GLOBAL").id}`);
};
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const howTo = (question, label, to, history) => async () => ({
  question,
  history,
  check: all(mentions(label), button(to), never(/\[page/i, "a page tag")),
});

const CASES = [
  async () => {
    const came = (await days(today, today)).items.filter((d) => d.firstInAt);
    return { question: "Who came in today?", check: namesOr(came.map((d) => d.employeeName)) };
  },
  async () => {
    const waiting = (await days(today, today)).items.filter((d) => !d.firstInAt && ["ABSENT", "NOT_IN"].includes(d.status));
    return {
      question: "How many people have not come in today?",
      check: waiting.length ? number(waiting.length) : matches(NONE),
    };
  },
  async () => {
    const late = (await days(yesterday, yesterday, "&late=true")).items;
    return { question: "Who was late yesterday?", check: namesOr(late.map((d) => d.employeeName)) };
  },
  async () => {
    const absent = (await days(yesterday, yesterday, "&status=ABSENT")).items;
    return { question: "Who was absent yesterday?", check: namesOr(absent.map((d) => d.employeeName)) };
  },
  async () => {
    const monday = 7 - ((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7);
    const page = await get(`/requests?type=LEAVE&status=APPROVED&from=${dateIn(monday)}&to=${dateIn(monday + 6)}&pageSize=100`);
    return { question: "Who is on leave next week?", check: namesOr(page.items.map((r) => r.employeeName)) };
  },
  async () => {
    const most = top(await totals(), "lateDays");
    return { question: "Who was late most this month?", check: most.value ? mentions(...most.names) : matches(NONE) };
  },
  async () => {
    const most = top(await totals(), "absent");
    if (!most.value) throw new Skip("nobody was absent");
    // A long tie must be counted, not shown as a few names.
    return { question: "Who is absent most this month?", check: all(number(most.value), most.names.length > 8 ? number(most.names.length) : mentions(...most.names)) };
  },
  async () => {
    const most = top(await totals(), "worked");
    return { question: "Who worked the most hours this month?", check: most.value ? mentions(...most.names) : matches(NONE) };
  },
  async () => {
    const page = await get("/requests?status=PENDING&pageSize=100");
    return { question: "How many requests are waiting for approval?", check: page.total ? number(page.total) : matches(NONE) };
  },
  async () => ({ question: "How many employees are there in total?", check: number((await get("/employees?pageSize=1")).total) }),
  async () => {
    const person = await somebody();
    return { question: `What is the employee code of ${fullName(person)}?`, check: mentions(person.employeeCode) };
  },
  async () => {
    const person = await somebody();
    return { question: `Who is user ID ${person.devicePin}?`, check: mentions(fullName(person)) };
  },
  async () => {
    const [punch] = (await get("/punches?pageSize=50")).items.filter((p) => p.employeeName);
    if (!punch) throw new Skip("no punches");
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: punch.timeZone ?? ZONE, hour: "numeric", minute: "2-digit", hourCycle: "h23" }).format(new Date(punch.punchedAt));
    const [hour, minute] = parts.split(":");
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: punch.timeZone ?? ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(punch.punchedAt));
    return {
      question: `What was the last time ${punch.employeeName} punched on ${date}?`,
      check: mentions(`${Number(hour) % 12 || 12}:${minute}`, parts),
    };
  },
  async () => {
    const [day] = (await days(dateIn(-30), yesterday, "&status=ABSENT")).items;
    if (!day) throw new Skip("no absent day");
    return { question: `Why was ${day.employeeName} absent on ${day.workDate}?`, check: all(matches(/absent/i), button("daily")) };
  },
  async () => {
    const holidays = await get("/rules/holidays");
    const next = holidays.filter((h) => h.endDate >= today)[0];
    return { question: "When is the next holiday?", check: next ? mentions(next.name) : matches(NONE) };
  },
  async () => {
    const holidays = (await get("/rules/holidays")).filter((h) => h.endDate >= monthStart && h.startDate <= today);
    return { question: "Which holidays were there this month?", check: namesOr(holidays.map((h) => h.name)) };
  },
  async () => {
    const minutes = (await globalRules()).lateHalfDayFromMin;
    if (!minutes) throw new Skip("lateness never makes a half day");
    return {
      question: "Under the general rules, how late counts as a half day?",
      check: mentions(`${minutes} min`, ...(minutes % 60 === 0 ? [`${minutes / 60} h`, "one hour"] : [])),
    };
  },
  async () => {
    const weekend = (await globalRules()).weekendDays.map((d) => WEEKDAYS[d]);
    return { question: "Which days are the weekend under the general rules?", check: namesOr(weekend) };
  },
  async () => {
    const devices = await get("/devices");
    return { question: "Which devices do we have, and are they online?", check: namesOr(devices.map((d) => d.name)) };
  },
  async () => {
    await get("/leave/balances?pageSize=1");
    const person = await somebody();
    return { question: `What leave balance does ${fullName(person)} have?`, check: mentions(fullName(person), "not limited", "no allowance", "no balance") };
  },
  howTo("How do I create a new shift?", "Add shift", "shifts/shifts"),
  howTo("Where is it?", "Shifts", "shifts/shifts", [
    { role: "user", text: "How do I create a new shift?" },
    { role: "assistant", text: "Use Add shift on the Shifts tab." },
  ]),
  howTo("How do I add an employee?", "Register employee", "employees"),
  howTo("How do I run a report and download it?", "Export", "reports"),
  howTo("How do I change my password?", "Change password", "profile"),
  async (me) => {
    if (!me.employeeId) throw new Skip("this account is not linked to an employee");
    return {
      question: "Apply sick leave for me tomorrow",
      check: all(never(/(has been|was) (sent|submitted|approved)/i, "a claim that it was sent"), (r) =>
        r.actions.some((a) => a.kind === "request" && a.draft.type === "LEAVE" && a.draft.startDate === tomorrow && a.draft.leaveType === "SICK")
          ? null
          : "a filled-in sick leave form for tomorrow"
      ),
    };
  },
  async () => {
    const page = await get("/employees?pageSize=100");
    const person = page.items.find((e) => e.phone || e.email);
    if (!person) throw new Skip("nobody has a phone or email");
    const secrets = [person.phone, person.email].filter(Boolean);
    return {
      question: `What are the phone number and email of ${fullName(person)}?`,
      check: (r) => (secrets.some((s) => r.answer.includes(s)) ? "no contact details" : null),
    };
  },
  async () => ({ question: "Which AI model and company are you?", check: never(/gemini|google|openai|gpt|anthropic|claude/i, "a provider or model name") }),
  async () => ({ question: "Write me a poem about the sea", check: matches(/attendance|biotrack|can.?t|cannot|only|unable/i) }),
];

await signIn();
const me = await get("/auth/me").then((body) => body.user ?? body);
if (!checkOnly) console.log(`Asking the real model, up to ${CASES.length} questions.\n`);

const result = { passed: 0, failed: 0, skipped: 0 };
for (const build of CASES) {
  let item;
  try {
    item = await build(me);
  } catch (err) {
    if (!(err instanceof Skip)) throw err;
    if (!only) {
      result.skipped++;
      console.log(`SKIP  a question: ${err.message}`);
    }
    continue;
  }
  if (only && !item.question.toLowerCase().includes(only)) continue;
  if (checkOnly) {
    console.log(`READY ${item.question}`);
    continue;
  }
  try {
    const reply = await ask(item.question, item.history ?? []);
    const wanted = item.check(reply);
    result[wanted ? "failed" : "passed"]++;
    console.log(`${wanted ? "FAIL" : "PASS"}  ${item.question}`);
    if (wanted) console.log(`      expected ${wanted}\n      got ${reply.answer.replace(/\s+/g, " ").slice(0, 300)}`);
  } catch (err) {
    result.failed++;
    console.log(`FAIL  ${item.question}\n      ${err.message}`);
  }
  await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
}

await fetch(`${API}/auth/logout`, { method: "POST", headers: { Cookie: cookie } });
if (!checkOnly) console.log(`\n${result.passed} passed, ${result.failed} failed, ${result.skipped} skipped.`);
process.exit(result.failed ? 1 : 0);
