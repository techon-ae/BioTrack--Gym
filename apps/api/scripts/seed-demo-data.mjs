#!/usr/bin/env node
/* eslint-disable no-console -- this is a CLI tool that prints to the terminal */
/* global console, process, fetch */
/**
 * Fills a company with realistic demo data for manual testing, through the real API
 * (so every rule and permission runs as it would from the screens).
 *
 *   pnpm demo:seed                       (company mphasis-demo, admin / admin123)
 *   pnpm demo:seed -- --days 21 --api http://127.0.0.1:4000/api --corporate mphasis-demo
 *
 * Safe to run again: anything that already exists (matched by name or code) is reused.
 * Needs the API running (pnpm dev). The two branches made by pnpm db:seed:demo are required;
 * the people of an optional branch are added only if it exists.
 *
 * Adds: departments, designations, ~24 members, groups, demo machines, three weeks of punches
 * (on time, late, early, absent, missing check-out, break punches) and two logins. The time
 * tables below only shape the made-up punches; nothing schedules anyone.
 */
// ── Options ───────────────────────────────────────────────────────────
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : fallback;
};
const API = arg("api", "http://127.0.0.1:4000/api");
const CORPORATE = arg("corporate", "mphasis-demo");
const USER = arg("user", "admin@mphasis.com");
const PASSWORD = arg("password", "admin123");
const DAYS = Number(arg("days", "21"));

// ── Small helpers ─────────────────────────────────────────────────────
let cookie = "";
async function api(method, path, body) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const setCookie = res.headers.get("set-cookie");
  if (setCookie) cookie = setCookie.split(";")[0];
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const msg = Array.isArray(data?.message) ? data.message.join("; ") : data?.message ?? res.statusText;
    const err = new Error(`${method} ${path} -> ${res.status}: ${msg}`);
    err.status = res.status;
    throw err;
  }
  return data;
}
const log = (...a) => console.log(...a);
const byName = (list, name) => list.find((x) => x.name.toLowerCase() === name.toLowerCase());

/** Deterministic 0..1 from a text, so re-runs make the same punches (duplicates are ignored). */
function chance(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}
const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const weekday = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();
function localNow(timeZone) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
    }).formatToParts(new Date()).map((x) => [x.type, x.value])
  );
  return `${p.year}-${p.month}-${p.day} ${p.hour === "24" ? "00" : p.hour}:${p.minute}:${p.second}`;
}
/** "2026-11-10" + "09:00" + minutes offset -> "2026-11-10 09:07:00" (rolls over midnight). */
function at(date, hhmm, plusMinutes = 0, plusSeconds = 0) {
  const [h, m] = hhmm.split(":").map(Number);
  const t = new Date(Date.parse(`${date}T00:00:00Z`) + ((h * 60 + m + plusMinutes) * 60 + plusSeconds) * 1000);
  return t.toISOString().slice(0, 19).replace("T", " ");
}

// ── Demo content ──────────────────────────────────────────────────────
const DEPARTMENTS = {
  "Abu Dhabi Hub": ["it department", "Operations", "Finance"],
  "Bangalore HQ": ["Technology & Operations", "Customer Support", "Human Resources"],
  "techon innovations calicut": ["Software Development", "Quality Assurance"],
};
/** Not made by db:seed:demo, so skipped (with its people and machine) where it does not exist. */
const OPTIONAL_BRANCHES = ["techon innovations calicut"];
const DESIGNATIONS = [
  { name: "Software Engineer", departments: ["it department", "Technology & Operations", "Software Development"] },
  { name: "Team Lead", departments: ["it department", "Technology & Operations", "Software Development", "Customer Support", "Operations"] },
  { name: "Operations Executive", departments: ["Operations"] },
  { name: "Accountant", departments: ["Finance"] },
  { name: "Support Agent", departments: ["Customer Support"] },
  { name: "HR Executive", departments: ["Human Resources"] },
  { name: "QA Engineer", departments: ["Quality Assurance"] },
];
// code, first, last, branch, department, designation, groups
const MEMBERS = [
  ["DM-001", "Aisha", "Rahman", "Abu Dhabi Hub", "Operations", "Team Lead", []],
  ["DM-002", "Omar", "Haddad", "Abu Dhabi Hub", "Operations", "Operations Executive", ["Night Team"]],
  ["DM-003", "Fatima", "Al Mansoori", "Abu Dhabi Hub", "Operations", "Operations Executive", ["Night Team"]],
  ["DM-004", "Yusuf", "Karim", "Abu Dhabi Hub", "Operations", "Operations Executive", ["Field Staff"]],
  ["DM-005", "Mariam", "Saleh", "Abu Dhabi Hub", "Finance", "Accountant", []],
  ["DM-006", "Khalid", "Nasser", "Abu Dhabi Hub", "Finance", "Accountant", []],
  ["DM-007", "Hana", "Yousef", "Abu Dhabi Hub", "it department", "Software Engineer", []],
  ["DM-008", "Tariq", "Aziz", "Abu Dhabi Hub", "it department", "Team Lead", []],
  ["DM-009", "Priya", "Sharma", "Bangalore HQ", "Technology & Operations", "Team Lead", []],
  ["DM-010", "Rahul", "Verma", "Bangalore HQ", "Technology & Operations", "Software Engineer", []],
  ["DM-011", "Ananya", "Iyer", "Bangalore HQ", "Technology & Operations", "Software Engineer", []],
  ["DM-012", "Vikram", "Rao", "Bangalore HQ", "Technology & Operations", "Software Engineer", ["Night Team"]],
  ["DM-013", "Sneha", "Patel", "Bangalore HQ", "Customer Support", "Team Lead", []],
  ["DM-014", "Arjun", "Nair", "Bangalore HQ", "Customer Support", "Support Agent", []],
  ["DM-015", "Divya", "Menon", "Bangalore HQ", "Customer Support", "Support Agent", ["Field Staff"]],
  ["DM-016", "Karan", "Mehta", "Bangalore HQ", "Customer Support", "Support Agent", []],
  ["DM-017", "Neha", "Gupta", "Bangalore HQ", "Human Resources", "HR Executive", []],
  ["DM-018", "Rohit", "Singh", "Bangalore HQ", "Human Resources", "HR Executive", []],
  ["DM-019", "Fathima", "Beevi", "techon innovations calicut", "Software Development", "Team Lead", []],
  ["DM-020", "Akhil", "Krishnan", "techon innovations calicut", "Software Development", "Software Engineer", []],
  ["DM-021", "Sreya", "Menon", "techon innovations calicut", "Software Development", "Software Engineer", []],
  ["DM-022", "Nihal", "Rasheed", "techon innovations calicut", "Quality Assurance", "QA Engineer", ["Field Staff"]],
  ["DM-023", "Anjali", "Das", "techon innovations calicut", "Quality Assurance", "QA Engineer", []],
  ["DM-024", "Faris", "Muhammed", "techon innovations calicut", "Quality Assurance", "QA Engineer", ["Night Team"]],
];
const GROUPS = [
  { name: "Night Team", description: "Works the 22:00 to 06:00 shift" },
  { name: "Field Staff", description: "Visits customer sites" },
];
const TIME_TABLES = [
  { name: "General 9 to 6", startTime: "09:00", endTime: "18:00" },
  { name: "Morning 7 to 3", startTime: "07:00", endTime: "15:00" },
  { name: "Night 10 to 6", startTime: "22:00", endTime: "06:00" },
];
const SHIFTS = [
  { name: "General Mon to Fri", timeTable: "General 9 to 6", weekdays: [1, 2, 3, 4, 5] },
  { name: "Support Mon to Sat", timeTable: "Morning 7 to 3", weekdays: [1, 2, 3, 4, 5, 6] },
  { name: "Night Sun to Thu", timeTable: "Night 10 to 6", weekdays: [0, 1, 2, 3, 4] },
];
/** Which hours each department keeps in the made-up punches (groups and one person override it). */
const DEPARTMENT_SHIFT = { "Customer Support": "Support Mon to Sat" };
const DEFAULT_SHIFT = "General Mon to Fri";

// ── Steps ─────────────────────────────────────────────────────────────
async function main() {
  log(`Signing in to ${CORPORATE} as ${USER} at ${API} ...`);
  await api("POST", "/auth/login", { identifier: USER, password: PASSWORD });

  // Branches (existing ones are used; creating more is limited by the company's plan)
  const branches = await api("GET", "/organization/branches");
  const branchOf = (name) => {
    const b = byName(branches, name);
    if (!b) throw new Error(`Branch "${name}" not found. Edit DEPARTMENTS in this script to match your branches.`);
    return b;
  };

  const demoBranches = Object.keys(DEPARTMENTS).filter((name) => {
    if (byName(branches, name) || !OPTIONAL_BRANCHES.includes(name)) return true;
    log(`  = branch ${name} does not exist, its people are skipped`);
    return false;
  });
  const demoMembers = MEMBERS.filter((e) => demoBranches.includes(e[3]));

  // Departments
  let departments = await api("GET", "/organization/departments");
  for (const branchName of demoBranches) {
    const branch = branchOf(branchName);
    for (const name of DEPARTMENTS[branchName]) {
      if (departments.some((d) => d.name.toLowerCase() === name.toLowerCase() && d.branchId === branch.id)) continue;
      await api("POST", "/organization/departments", { name, branchId: branch.id });
      log(`  + department ${name} (${branchName})`);
    }
  }
  departments = await api("GET", "/organization/departments");
  // Department names are unique per branch only, so a department is always found within its branch.
  const deptOf = (branchName, name) => {
    const branchId = branchOf(branchName).id;
    return byName(departments.filter((d) => d.branchId === branchId), name);
  };
  const demoDepts = demoBranches.flatMap((branchName) => DEPARTMENTS[branchName].map((name) => deptOf(branchName, name)));

  // Designations
  let designations = await api("GET", "/organization/designations");
  for (const d of DESIGNATIONS) {
    if (byName(designations, d.name)) continue;
    const depts = demoDepts.filter((x) => d.departments.some((name) => name.toLowerCase() === x.name.toLowerCase()));
    if (depts.length === 0) continue;
    await api("POST", "/organization/designations", {
      name: d.name,
      departmentIds: depts.map((x) => x.id),
      branchIds: [...new Set(depts.map((x) => x.branchId))],
    });
    log(`  + designation ${d.name}`);
  }
  designations = await api("GET", "/organization/designations");

  // Members
  const existing = (await api("GET", "/members?page=1&pageSize=200&search=DM-")).items;
  for (const [i, [code, first, last, branchName, deptName, desigName]] of demoMembers.entries()) {
    if (existing.some((e) => e.memberCode === code)) continue;
    await api("POST", "/members", {
      memberCode: code,
      devicePin: String(3001 + i),
      firstName: first,
      lastName: last,
      email: `${first}.${last}`.toLowerCase().replace(/\s+/g, "") + "@demo.local",
      branchId: branchOf(branchName).id,
      departmentId: deptOf(branchName, deptName).id,
      designationId: byName(designations, desigName)?.id,
      joinDate: "2026-01-05",
    });
    log(`  + member ${code} ${first} ${last}`);
  }
  const members = (await api("GET", "/members?page=1&pageSize=200&search=DM-")).items;
  const empOf = (code) => members.find((e) => e.memberCode === code);

  // Groups
  const groups = await api("GET", "/members/groups");
  for (const g of GROUPS) {
    const memberIds = demoMembers.filter((e) => e[6].includes(g.name)).map((e) => empOf(e[0]).id);
    const found = byName(groups, g.name);
    if (found) continue;
    await api("POST", "/members/groups", { name: g.name, description: g.description, memberIds });
    log(`  + group ${g.name} (${memberIds.length} people)`);
  }

  // Machines: one demo gate per branch (new secret each run, only for these demo machines)
  let devices = await api("GET", "/devices");
  const gates = {};
  for (const [i, branchName] of demoBranches.entries()) {
    const branch = branchOf(branchName);
    const serial = `DEMO-GATE-${i + 1}`;
    let device = devices.find((d) => d.serialNumber === serial);
    let secret;
    if (!device) {
      const res = await api("POST", "/devices", {
        name: `Demo gate - ${branchName}`,
        serialNumber: serial,
        ipAddress: `10.20.0.${i + 11}`,
        branchId: branch.id,
        deviceType: "BOTH",
        connectionMode: "PUSH",
      });
      device = res.device;
      secret = res.secret;
      log(`  + machine ${device.name}`);
    } else {
      secret = (await api("POST", `/devices/${device.id}/rotate-secret`)).secret;
    }
    gates[branchName] = { serial, secret, timeZone: branch.timezone };
  }

  // Punches for the last DAYS days
  let total = 0;
  for (const [branchName, gate] of Object.entries(gates)) {
    const now = localNow(gate.timeZone);
    const punches = [];
    for (const [code, , , empBranch, deptName, , groupNames] of demoMembers) {
      if (empBranch !== branchName) continue;
      const emp = empOf(code);
      const shiftName = groupNames.includes("Night Team")
        ? "Night Sun to Thu"
        : code === "DM-020"
          ? "Support Mon to Sat"
          : DEPARTMENT_SHIFT[deptName] ?? DEFAULT_SHIFT;
      const shiftDef = SHIFTS.find((s) => s.name === shiftName);
      const tt = TIME_TABLES.find((t) => t.name === shiftDef.timeTable);
      for (let n = DAYS; n >= 0; n--) {
        const day = addDays(now.slice(0, 10), -n);
        if (!shiftDef.weekdays.includes(weekday(day))) continue;
        punches.push(...dayPunches(emp.devicePin, day, tt, `${code}|${day}`));
      }
    }
    const happened = punches.filter((p) => p.time <= now);
    for (let i = 0; i < happened.length; i += 400) {
      await api("POST", "/device/punches", { serialNumber: gate.serial, secret: gate.secret, punches: happened.slice(i, i + 400) });
    }
    total += happened.length;
    log(`  + ${happened.length} punches at ${branchName}`);
  }
  log(`  = ${total} punches sent (repeats are ignored by the server)`);

  // Logins: a team lead (manager of Customer Support) and a member
  await ensureUser({ role: "MANAGER", memberId: empOf("DM-013").id, email: "sneha.lead@demo.local" });
  await ensureUser({ role: "EMPLOYEE", memberId: empOf("DM-010").id, email: "rahul@demo.local" });

  log("\nDone. Logins (password admin123): admin, hradmin, branchadmin, manager, employee (@mphasis.com), sneha.lead, rahul (@demo.local)");
}

/** One person's punches on one day, with a mix of normal and problem days. */
function dayPunches(pin, day, tt, key) {
  const r = chance(key);
  const jitter = Math.round(chance(`${key}|j`) * 8) - 4; // -4..+4 min
  const out = [];
  const push = (time, state) => out.push({ pin, time, state, verifyMode: chance(`${key}|${state}`) > 0.3 ? "FINGERPRINT" : "FACE" });
  if (r < 0.07) return out; // absent
  const lateBy = r < 0.17 ? 6 + Math.round(chance(`${key}|l`) * 40) : r < 0.2 ? 130 : 0; // late, or very late
  const workMinutes = ((Number(tt.endTime.slice(0, 2)) * 60 + Number(tt.endTime.slice(3))) - (Number(tt.startTime.slice(0, 2)) * 60 + Number(tt.startTime.slice(3))) + 1440) % 1440;
  push(at(day, tt.startTime, -10 + jitter + lateBy, 12), "CHECK_IN");
  if (tt.name === "General 9 to 6" && chance(`${key}|b`) < 0.35) {
    push(at(day, "13:02", 0, 30), "BREAK_OUT");
    push(at(day, "13:58", Math.round(chance(`${key}|bb`) * 10), 5), "BREAK_IN");
  }
  if (r >= 0.2 && r < 0.25) return out; // forgot to check out
  const earlyBy = r >= 0.25 && r < 0.33 ? 20 + Math.round(chance(`${key}|e`) * 70) : 0;
  const stayBy = r >= 0.33 && r < 0.43 ? 45 + Math.round(chance(`${key}|o`) * 75) : 5 + Math.round(chance(`${key}|s`) * 10);
  push(at(day, tt.startTime, workMinutes - earlyBy + (earlyBy ? 0 : stayBy), 40), "CHECK_OUT");
  return out;
}

async function ensureUser({ role, memberId, email }) {
  try {
    await api("POST", "/users", { email, password: "admin123", role, memberId });
    log(`  + login ${email} (${role})`);
  } catch (err) {
    if (err.status === 409) log(`  = login ${email} already exists`);
    else log(`  ! login ${email} skipped: ${err.message}`);
  }
}

main().catch((err) => {
  console.error(`\nDemo data stopped: ${err.message}`);
  process.exit(1);
});
