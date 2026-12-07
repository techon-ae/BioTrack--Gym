#!/usr/bin/env node
/* eslint-disable no-console -- this is a CLI tool that prints to the terminal */
/* global console, process, fetch */
/**
 * Fills a company with realistic demo data for manual testing, through the real API
 * (so every rule, permission and attendance trigger runs as it would from the screens).
 *
 *   pnpm demo:seed                       (company mphasis-demo, admin / admin123)
 *   pnpm demo:seed -- --days 21 --api http://127.0.0.1:4000/api --corporate mphasis-demo
 *
 * Safe to run again: anything that already exists (matched by name or code) is reused.
 * Needs the API running (pnpm dev) and the database reachable through DATABASE_URL, from the
 * environment or else apps/api/.env (used for one step only: moving the demo assignments into
 * the past, because the screens only allow assignments from today on). The two branches made by
 * pnpm db:seed:demo are required; the people of an optional branch are added only if it exists.
 *
 * Adds: departments, designations, ~24 employees, groups, breaks, time tables, shifts,
 * assignments, a holiday and a department rule set, demo machines, three weeks of punches
 * (on time, late, early, absent, missing check-out, break punches), requests in every state,
 * two logins and a broadcast. Then queues the attendance engine for the whole period.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..", "..");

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
/** Days before the punch history that are recalculated too, so earlier demo runs leave no stale days. */
const CLEANUP_DAYS = 14;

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
const EMPLOYEES = [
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
const BREAKS = [
  { name: "lunch", startTime: "13:00", endTime: "14:00" },
  { name: "Tea break", startTime: "16:00", endTime: "16:15" },
  { name: "Night meal", startTime: "02:00", endTime: "02:30" },
];
const TIME_TABLES = [
  { name: "General 9 to 6", startTime: "09:00", endTime: "18:00", breaks: ["lunch", "Tea break"] },
  { name: "Morning 7 to 3", startTime: "07:00", endTime: "15:00", breaks: [] },
  { name: "Night 10 to 6", startTime: "22:00", endTime: "06:00", breaks: ["Night meal"] },
];
const SHIFTS = [
  { name: "General Mon to Fri", timeTable: "General 9 to 6", periodType: "DAILY", weekdays: [1, 2, 3, 4, 5] },
  { name: "Support Mon to Sat", timeTable: "Morning 7 to 3", periodType: "DAILY", weekdays: [1, 2, 3, 4, 5, 6] },
  { name: "Night Sun to Thu", timeTable: "Night 10 to 6", periodType: "DAILY", weekdays: [0, 1, 2, 3, 4] },
];
/** Which shift each department works (groups and one person override it). */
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
  const demoEmployees = EMPLOYEES.filter((e) => demoBranches.includes(e[3]));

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

  // Employees
  const existing = (await api("GET", "/employees?page=1&pageSize=200&search=DM-")).items;
  for (const [i, [code, first, last, branchName, deptName, desigName]] of demoEmployees.entries()) {
    if (existing.some((e) => e.employeeCode === code)) continue;
    await api("POST", "/employees", {
      employeeCode: code,
      devicePin: String(3001 + i),
      firstName: first,
      lastName: last,
      email: `${first}.${last}`.toLowerCase().replace(/\s+/g, "") + "@demo.local",
      branchId: branchOf(branchName).id,
      departmentId: deptOf(branchName, deptName).id,
      designationId: byName(designations, desigName)?.id,
      joinDate: "2026-01-05",
    });
    log(`  + employee ${code} ${first} ${last}`);
  }
  const employees = (await api("GET", "/employees?page=1&pageSize=200&search=DM-")).items;
  const empOf = (code) => employees.find((e) => e.employeeCode === code);

  // Groups
  let groups = await api("GET", "/employees/groups");
  for (const g of GROUPS) {
    const memberIds = demoEmployees.filter((e) => e[6].includes(g.name)).map((e) => empOf(e[0]).id);
    const found = byName(groups, g.name);
    if (found) continue;
    await api("POST", "/employees/groups", { name: g.name, description: g.description, memberIds });
    log(`  + group ${g.name} (${memberIds.length} people)`);
  }
  groups = await api("GET", "/employees/groups");

  // Breaks, time tables, shifts
  let breaks = await api("GET", "/shifts/breaks");
  for (const b of BREAKS) {
    if (byName(breaks, b.name)) continue;
    await api("POST", "/shifts/breaks", b);
    log(`  + break ${b.name}`);
  }
  breaks = await api("GET", "/shifts/breaks");

  let timeTables = await api("GET", "/shifts/time-tables");
  for (const t of TIME_TABLES) {
    if (byName(timeTables, t.name)) continue;
    await api("POST", "/shifts/time-tables", {
      name: t.name,
      startTime: t.startTime,
      endTime: t.endTime,
      crossesMidnight: t.endTime < t.startTime,
      breakIds: t.breaks.map((n) => byName(breaks, n).id),
    });
    log(`  + time table ${t.name}`);
  }
  timeTables = await api("GET", "/shifts/time-tables");

  let shifts = await api("GET", "/shifts");
  for (const s of SHIFTS) {
    if (byName(shifts, s.name)) continue;
    await api("POST", "/shifts", {
      name: s.name,
      timeTableId: byName(timeTables, s.timeTable).id,
      periodType: s.periodType,
      weekdays: s.weekdays,
    });
    log(`  + shift ${s.name}`);
  }
  shifts = await api("GET", "/shifts");
  const shiftOf = (name) => byName(shifts, name);

  // Assignments: every demo department, the Night Team group, and one person on a personal shift
  const today = localNow("Asia/Kolkata").slice(0, 10);
  const createdAssignments = [];
  const assign = async (shiftName, targetType, targetIds, label) => {
    try {
      await api("POST", "/shifts/assignments", { shiftId: shiftOf(shiftName).id, targetType, targetIds, startDate: today });
      createdAssignments.push(label);
      log(`  + assignment ${shiftName} -> ${label}`);
    } catch (err) {
      if (err.status === 409 || err.status === 400) log(`  = assignment ${shiftName} -> ${label} (already set)`);
      else throw err;
    }
  };
  for (const d of demoDepts) await assign(DEPARTMENT_SHIFT[d.name] ?? DEFAULT_SHIFT, "DEPARTMENT", [d.id], d.name);
  await assign("Night Sun to Thu", "GROUP", [byName(groups, "Night Team").id], "Night Team");
  const akhil = empOf("DM-020");
  if (akhil) await assign("Support Mon to Sat", "EMPLOYEE", [akhil.id], "Akhil Krishnan");
  await backdateAssignments(today);

  // Rules: a holiday on a recent weekday, and a friendlier rule set for Customer Support
  const ruleSets = await api("GET", "/rules");
  const global = ruleSets.find((r) => r.scope === "GLOBAL");
  const globalFull = await api("GET", `/rules/${global.id}`);
  let holidayDate = addDays(today, -9);
  while ([0, 6].includes(weekday(holidayDate))) holidayDate = addDays(holidayDate, -1);
  const holidayList = await api("GET", "/rules/holidays");
  if (!holidayList.some((h) => h.name === "Demo company holiday")) {
    await api("POST", "/rules/holidays", { name: "Demo company holiday", startDate: holidayDate, endDate: holidayDate, appliesTo: "ALL" });
    log(`  + holiday Demo company holiday on ${holidayDate}`);
  }
  await ensureSupportRules(ruleSets, globalFull, deptOf("Bangalore HQ", "Customer Support"));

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
  const holidays = new Set([holidayDate, ...holidayList.flatMap((h) => (h.appliesTo === "ALL" && h.startDate === h.endDate ? [h.startDate] : []))]);
  const weekend = new Set(globalFull.weekendDays);
  let total = 0;
  for (const [branchName, gate] of Object.entries(gates)) {
    const now = localNow(gate.timeZone);
    const punches = [];
    for (const [code, , , empBranch, deptName, , groupNames] of demoEmployees) {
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
        if (holidays.has(day)) continue;
        if (weekend.has(weekday(day)) && shiftName === DEFAULT_SHIFT) continue;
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

  // Requests in every state (only once)
  const anyRequest = await api("GET", `/requests?employeeId=${empOf("DM-010").id}&pageSize=5`);
  if ((anyRequest.items ?? anyRequest).length === 0) await seedRequests(today, empOf);

  // Logins: a team lead (manager of Customer Support) and an employee
  await ensureUser({ role: "MANAGER", employeeId: empOf("DM-013").id, email: "sneha.lead@demo.local" });
  await ensureUser({ role: "EMPLOYEE", employeeId: empOf("DM-010").id, email: "rahul@demo.local" });

  // A broadcast to the Abu Dhabi machines
  try {
    const messages = await api("GET", "/messages?page=1&pageSize=50");
    const list = messages.items ?? messages;
    if (!list.some((m) => m.content?.startsWith("Welcome to the new attendance system"))) {
      await api("POST", "/messages", {
        kind: "PUBLIC",
        content: "Welcome to the new attendance system. Please punch in and out every day.",
        durationMinutes: 1440,
        branchIds: [branchOf("Abu Dhabi Hub").id],
      });
      log("  + broadcast to Abu Dhabi Hub machines");
    }
  } catch (err) {
    log(`  ! broadcast skipped: ${err.message}`);
  }

  // Work everything out: absent days and the new shifts need a full recalculation
  const res = await api("POST", "/attendance/recalculate", { from: addDays(today, -DAYS - CLEANUP_DAYS), to: today });
  log(`  = attendance engine queued ${res.queued} employee-days (watch Daily Attendance fill in)`);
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

async function seedRequests(today, empOf) {
  const req = async (body, label) => {
    try {
      await api("POST", "/requests", body);
      log(`  + request ${label}`);
    } catch (err) {
      log(`  ! request ${label} skipped: ${err.message}`);
    }
  };
  const nextMonday = (() => {
    let d = addDays(today, 1);
    while (weekday(d) !== 1) d = addDays(d, 1);
    return d;
  })();
  let lastWeekday = addDays(today, -3);
  while ([0, 6].includes(weekday(lastWeekday))) lastWeekday = addDays(lastWeekday, -1);

  await req({ employeeId: empOf("DM-011").id, type: "LEAVE", startDate: addDays(lastWeekday, -1), endDate: lastWeekday, reason: "Family function", autoApprove: true }, "leave (approved)");
  await req({ employeeId: empOf("DM-016").id, type: "LEAVE", startDate: nextMonday, endDate: addDays(nextMonday, 2), reason: "Travelling home" }, "leave (pending)");
  await req({ employeeId: empOf("DM-014").id, type: "MANUAL_LOG", punchTime: `${lastWeekday}T15:05`, punchState: "CHECK_OUT", reason: "Forgot to check out" }, "manual punch (pending)");
  await req({ employeeId: empOf("DM-010").id, type: "OVERTIME", startAt: `${lastWeekday}T18:00`, endAt: `${lastWeekday}T20:30`, reason: "Release support" }, "overtime (pending)");
  const trainee = empOf("DM-021") ?? empOf("DM-012");
  await req({ employeeId: trainee.id, type: "TRAINING", startAt: `${nextMonday}T10:00`, endAt: `${nextMonday}T13:00`, reason: "Security training", autoApprove: true }, "training (approved)");
  await req({ employeeId: empOf("DM-006").id, type: "LEAVE", startDate: addDays(nextMonday, 7), endDate: addDays(nextMonday, 7), reason: "Personal work" }, "leave (pending, to reject)");
}

/** Customer Support gets its own rule set with a 10 minute grace. */
async function ensureSupportRules(ruleSets, globalFull, support) {
  let supportRules = byName(ruleSets, "Support team rules");
  if (!supportRules) {
    if (ruleSets.some((r) => r.departments?.some((d) => d.id === support.id))) return; // already has one
    const { id, name, scope, isActive, employeeGroupId, employeeGroupName, departmentIds, employees, createdAt, updatedAt, ...settings } = globalFull;
    void [id, name, scope, isActive, employeeGroupId, employeeGroupName, departmentIds, employees, createdAt, updatedAt];
    try {
      await api("POST", "/rules", {
        ...settings,
        name: "Support team rules",
        scope: "DEPARTMENT",
        departmentIds: [support.id],
        lateGraceMinutes: 10,
        earlyGraceMinutes: 5,
      });
      log("  + rule set Support team rules (10 min late grace)");
    } catch (err) {
      log(`  ! rule set skipped: ${err.message}`);
      return;
    }
    supportRules = byName(await api("GET", "/rules"), "Support team rules");
  }
}

async function ensureUser({ role, employeeId, email }) {
  try {
    await api("POST", "/users", { email, password: "admin123", role, employeeId });
    log(`  + login ${email} (${role})`);
  } catch (err) {
    if (err.status === 409) log(`  = login ${email} already exists`);
    else log(`  ! login ${email} skipped: ${err.message}`);
  }
}

/**
 * The screens only allow assignments from today, because finished days are locked. For a
 * demo with history, the demo assignments that have no locked days yet are moved back.
 */
async function backdateAssignments(today) {
  const url =
    process.env.DATABASE_URL ??
    readFileSync(join(root, "apps", "api", ".env"), "utf8").match(/^DATABASE_URL\s*=\s*"?([^"\n]+)"?/m)?.[1];
  if (!url) throw new Error("DATABASE_URL not set and not found in apps/api/.env");
  const require = createRequire(join(root, "packages", "db", "package.json"));
  const { Client } = require("pg");
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    // Start them on the first day that has punches, so earlier days are not shown as absent.
    const from = addDays(today, -DAYS);
    const res = await client.query(
      `UPDATE schedule_assignments a SET start_date = $1
         FROM organizations o
        WHERE o.id = a.organization_id AND o.slug = $2
          AND a.start_date <> $1 AND a.end_date IS NULL
          AND a.shift_id IN (SELECT id FROM shifts WHERE name = ANY($3) AND organization_id = o.id)`,
      [from, CORPORATE, SHIFTS.map((s) => s.name)]
    );
    if (res.rowCount) log(`  ~ moved ${res.rowCount} demo assignment(s) to start ${from}, so past days have shifts`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(`\nDemo data stopped: ${err.message}`);
  process.exit(1);
});
