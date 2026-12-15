import http from "node:http";
import https from "node:https";
import { lookup } from "node:dns";
import { BlockList, isIP } from "node:net";

const TIMEOUT_MS = 15_000;

/** Addresses a company's gateway may never be at: this machine's own, link-local (cloud metadata) and multicast. */
const never = new BlockList();
never.addSubnet("0.0.0.0", 8, "ipv4");
never.addSubnet("169.254.0.0", 16, "ipv4");
never.addSubnet("224.0.0.0", 3, "ipv4");
never.addAddress("::", "ipv6");
never.addSubnet("fe80::", 10, "ipv6");
never.addSubnet("ff00::", 8, "ipv6");

/** Private networks: refused unless WHATSAPP_ALLOW_PRIVATE=true (a gateway inside the office). */
const privateNetworks = new BlockList();
privateNetworks.addSubnet("127.0.0.0", 8, "ipv4");
privateNetworks.addSubnet("10.0.0.0", 8, "ipv4");
privateNetworks.addSubnet("100.64.0.0", 10, "ipv4");
privateNetworks.addSubnet("172.16.0.0", 12, "ipv4");
privateNetworks.addSubnet("192.168.0.0", 16, "ipv4");
privateNetworks.addAddress("::1", "ipv6");
privateNetworks.addSubnet("fc00::", 7, "ipv6");

const allowPrivate = () => process.env.WHATSAPP_ALLOW_PRIVATE === "true";

/** Whether the worker may connect to an address. */
export function addressAllowed(address: string): boolean {
  const type = isIP(address) === 6 ? "ipv6" : "ipv4";
  return !never.check(address, type) && (allowPrivate() || !privateNetworks.check(address, type));
}

/**
 * Sends one message through the company's gateway: a JSON POST `{ "to": "<digits with country code>",
 * "message": "<text>" }` with the key in `Authorization: Bearer <key>`. Any 2xx answer counts as sent.
 * The address the name resolves to is checked on the connection itself, so the name cannot point
 * somewhere allowed for the check and somewhere else for the request. Throws with a short reason.
 *
 * The request format is our own choice: it has not been tried against a real gateway.
 */
export function sendWhatsApp(apiUrl: string, apiKey: string, to: string, message: string): Promise<void> {
  return new Promise((resolve, reject) => {
    let url: URL;
    try {
      url = new URL(apiUrl);
    } catch {
      reject(new Error("The gateway address is not a valid URL"));
      return;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      reject(new Error("The gateway address must start with http:// or https://"));
      return;
    }
    // A host written as an IP address is never looked up, so the lookup check below cannot see it.
    const literal = url.hostname.replace(/^\[|\]$/g, "");
    if (isIP(literal) && !addressAllowed(literal)) {
      reject(new Error(`The gateway address is not allowed (${literal}). For a gateway on your own network set WHATSAPP_ALLOW_PRIVATE=true on the worker.`));
      return;
    }
    const body = JSON.stringify({ to, message });
    const client = url.protocol === "https:" ? https : http;
    const req = client.request(
      url,
      {
        method: "POST",
        timeout: TIMEOUT_MS,
        headers: { "content-type": "application/json", "content-length": Buffer.byteLength(body), authorization: `Bearer ${apiKey}` },
        lookup: (host, options, callback) =>
          lookup(host, options, (err, address, family) => {
            if (err) return callback(err, address, family);
            const list = Array.isArray(address) ? address : [{ address, family }];
            const bad = list.find((a) => !addressAllowed(a.address));
            if (bad) return callback(new Error(`The gateway address is not allowed (${bad.address}). For a gateway on your own network set WHATSAPP_ALLOW_PRIVATE=true on the worker.`), "", 4);
            return callback(null, address, family);
          }),
      },
      (res) => {
        // The answer is not needed, only its status; drain it so the socket is freed.
        res.resume();
        const status = res.statusCode ?? 0;
        if (status >= 200 && status < 300) resolve();
        else reject(new Error(`The gateway answered ${status}`));
      }
    );
    req.on("timeout", () => req.destroy(new Error("The gateway did not answer in time")));
    req.on("error", reject);
    req.end(body);
  });
}
