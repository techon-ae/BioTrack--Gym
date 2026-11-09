#!/usr/bin/env node
/* eslint-disable no-console -- this is a CLI tool that prints to the terminal */
/* global console, process, setTimeout, fetch */
/**
 * Simulates a ZKTeco terminal in push (ADMS) mode so the message pipeline can be tried
 * without hardware. It does what a real device does: handshake, poll for commands every
 * few seconds, "run" them and report the result.
 *
 * Usage:
 *   node apps/api/scripts/simulate-device.mjs --sn <SERIAL> [--url http://127.0.0.1:4000]
 *                                              [--interval 5] [--fail] [--once]
 *
 *   --sn        Serial number of a device registered in the Devices screen (required)
 *   --url       API base URL (default http://127.0.0.1:4000)
 *   --interval  Seconds between polls (default 5)
 *   --fail      Report every command as failed (Return=-1) to test the FAILED path
 *   --once      Poll once and exit
 */

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index !== -1 && args[index + 1] ? args[index + 1] : fallback;
};

const serial = option("sn");
if (!serial) {
  console.error("Missing --sn <SERIAL>. Register a device in the Devices screen first.");
  process.exit(1);
}
const baseUrl = option("url", "http://127.0.0.1:4000").replace(/\/$/, "");
const intervalMs = Number(option("interval", "5")) * 1000;
const failAll = flag("fail");
const once = flag("once");

const log = (message) => console.log(`[${new Date().toLocaleTimeString()}] ${message}`);
const query = `SN=${encodeURIComponent(serial)}`;

async function call(path, init) {
  const response = await fetch(`${baseUrl}${path}`, init);
  const text = await response.text();
  if (!response.ok) throw new Error(`${path} -> ${response.status} ${text}`);
  return text.trim();
}

/** Parses `C:<id>:<command>` lines from a getrequest reply. */
function parseCommands(body) {
  if (!body || body === "OK") return [];
  return body
    .split(/\r?\n/)
    .map((line) => /^C:(\d+):(.*)$/.exec(line))
    .filter(Boolean)
    .map((match) => ({ id: Number(match[1]), command: match[2] }));
}

async function poll() {
  const commands = parseCommands(await call(`/iclock/getrequest?${query}`));
  if (commands.length === 0) return log("No pending commands.");

  const results = [];
  for (const { id, command } of commands) {
    log(`Command ${id}: ${command.replaceAll("\t", " | ")}`);
    results.push(`ID=${id}&Return=${failAll ? -1 : 0}&CMD=DATA`);
  }
  const reply = await call(`/iclock/devicecmd?${query}`, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: results.join("\n"),
  });
  log(`Reported ${results.length} result(s) (${failAll ? "failed" : "ok"}): ${reply}`);
}

async function main() {
  log(`Simulating device ${serial} against ${baseUrl}`);
  const handshake = await call(`/iclock/cdata?${query}&options=all&pushver=2.4.1`);
  log(`Handshake accepted:\n${handshake}`);

  do {
    try {
      await poll();
    } catch (error) {
      log(`Poll failed: ${error.message}`);
    }
    if (!once) await new Promise((resolve) => setTimeout(resolve, intervalMs));
  } while (!once);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
