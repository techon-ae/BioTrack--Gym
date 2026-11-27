import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { BlockList, isIP } from "node:net";
import { posix } from "node:path";
import { Readable } from "node:stream";
import { Client as FtpClient } from "basic-ftp";
import { Client as SshClient, type SFTPWrapper } from "ssh2";
import { MailerService } from "../../../common/mail/mailer.service";

const TIMEOUT_MS = 20_000;

export interface DeliveryFile {
  name: string;
  content: Buffer;
  contentType: string;
}

export interface ServerTarget {
  host: string;
  port: number;
  username: string;
  password: string;
  directory: string | null;
}

/** Addresses a delivery may never reach: this machine's own, link-local (cloud metadata) and multicast. */
const never = new BlockList();
never.addSubnet("0.0.0.0", 8, "ipv4");
never.addSubnet("169.254.0.0", 16, "ipv4");
never.addSubnet("224.0.0.0", 3, "ipv4");
never.addAddress("::", "ipv6");
never.addSubnet("fe80::", 10, "ipv6");
never.addSubnet("ff00::", 8, "ipv6");

/** Private networks: refused unless the server's owner allows them (an FTP server in the office). */
const privateNetworks = new BlockList();
privateNetworks.addSubnet("127.0.0.0", 8, "ipv4");
privateNetworks.addSubnet("10.0.0.0", 8, "ipv4");
privateNetworks.addSubnet("100.64.0.0", 10, "ipv4");
privateNetworks.addSubnet("172.16.0.0", 12, "ipv4");
privateNetworks.addSubnet("192.168.0.0", 16, "ipv4");
privateNetworks.addAddress("::1", "ipv6");
privateNetworks.addSubnet("fc00::", 7, "ipv6");

/** Sends a report file by email, FTP or SFTP. */
@Injectable()
export class ReportDeliveryService {
  constructor(
    private readonly mailer: MailerService,
    private readonly config: ConfigService
  ) {}

  emailAvailable(): boolean {
    return this.mailer.isConfigured();
  }

  email(to: string[], subject: string, text: string, file: DeliveryFile) {
    return this.mailer.send({
      to,
      subject,
      text,
      attachments: [{ filename: file.name, content: file.content, contentType: file.contentType }],
    });
  }

  /**
   * The address to connect to. The name is looked up here and that address is used, so a name cannot
   * point somewhere allowed during the check and somewhere else for the connection.
   */
  private async addressOf(host: string): Promise<string> {
    const addresses = isIP(host) ? [{ address: host, family: isIP(host) }] : await lookup(host, { all: true });
    const allowPrivate = this.config.get<string>("REPORT_DELIVERY_ALLOW_PRIVATE") === "true";
    for (const { address, family } of addresses) {
      const type = family === 6 ? "ipv6" : "ipv4";
      if (never.check(address, type) || (!allowPrivate && privateNetworks.check(address, type))) {
        throw new Error(
          `The server "${host}" has an address that is not allowed (${address}). For a server on your own network, set REPORT_DELIVERY_ALLOW_PRIVATE=true on the API.`
        );
      }
    }
    if (!addresses[0]) throw new Error(`The server "${host}" was not found.`);
    return addresses[0].address;
  }

  async ftp(target: ServerTarget, secure: boolean, file: DeliveryFile): Promise<void> {
    const address = await this.addressOf(target.host);
    const client = new FtpClient(TIMEOUT_MS);
    try {
      await client.access({
        host: address,
        port: target.port,
        user: target.username,
        password: target.password,
        secure,
        // The certificate must be for the name that was typed, not for the looked-up address.
        secureOptions: secure && !isIP(target.host) ? { servername: target.host } : undefined,
      });
      if (target.directory) await client.ensureDir(target.directory);
      await client.uploadFrom(Readable.from(file.content), file.name);
    } finally {
      client.close();
    }
  }

  /**
   * Uploads over SFTP. `knownFingerprint` is the server key seen before: a different key is refused, as
   * someone may be pretending to be the server. Returns the key's fingerprint, to remember.
   */
  async sftp(target: ServerTarget, knownFingerprint: string | null, file: DeliveryFile): Promise<string> {
    const address = await this.addressOf(target.host);
    const client = new SshClient();
    let fingerprint = "";
    let changed = false;
    try {
      await new Promise<void>((resolve, reject) => {
        client.once("ready", resolve);
        client.once("error", (err) =>
          reject(
            changed
              ? new Error("The server's key is not the one seen before. If the server was really replaced, save the schedule again with the password.")
              : err
          )
        );
        client.connect({
          host: address,
          port: target.port,
          username: target.username,
          password: target.password,
          readyTimeout: TIMEOUT_MS,
          hostVerifier: (key: Buffer) => {
            fingerprint = `SHA256:${createHash("sha256").update(key).digest("base64")}`;
            changed = knownFingerprint !== null && knownFingerprint !== fingerprint;
            return !changed;
          },
        });
      });
      const sftp = await new Promise<SFTPWrapper>((resolve, reject) =>
        client.sftp((err, wrapper) => (err ? reject(err) : resolve(wrapper)))
      );
      const path = target.directory ? posix.join(target.directory, file.name) : file.name;
      await this.withTimeout(
        new Promise<void>((resolve, reject) => sftp.writeFile(path, file.content, (err) => (err ? reject(err) : resolve()))),
        `Could not write ${path} on the server in time.`
      ).catch((err: Error) => {
        throw new Error(`Could not write ${path}: ${err.message}. Check that the folder exists and may be written to.`);
      });
      return fingerprint;
    } finally {
      client.end();
    }
  }

  private withTimeout<T>(work: Promise<T>, message: string): Promise<T> {
    let timer: NodeJS.Timeout;
    const limit = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error(message)), TIMEOUT_MS * 3)));
    return Promise.race([work, limit]).finally(() => clearTimeout(timer));
  }
}
