import { createServer, type Server } from "http";
import { createHash } from "crypto";
import type { Duplex } from "stream";

/**
 * A very small WebSocket server (RFC 6455): text messages in both directions, ping/pong, close.
 * It exists so the API needs no extra dependency to talk to terminals that connect out to us
 * (Timmy "websocket+json" devices). Not a general purpose library: no extensions, no compression.
 */
const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
/** Largest message accepted (a punch with a face photo can be a few hundred KB). */
const MAX_MESSAGE = 16 * 1024 * 1024;

const OP_CONT = 0x0;
const OP_TEXT = 0x1;
const OP_BINARY = 0x2;
const OP_CLOSE = 0x8;
const OP_PING = 0x9;
const OP_PONG = 0xa;

function frame(opcode: number, payload: Buffer): Buffer {
  const len = payload.length;
  let header: Buffer;
  if (len < 126) {
    header = Buffer.from([0x80 | opcode, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

export class MiniSocket {
  readonly remote: string;
  private buffer: Buffer = Buffer.alloc(0);
  private parts: Buffer[] = [];
  private partsSize = 0;
  private closed = false;
  private messageHandler: (text: string) => void = () => undefined;
  private closeHandler: () => void = () => undefined;
  /** When anything last arrived, and whether the other side has ever answered a ping. */
  lastHeardAt = Date.now();
  answersPings = false;

  constructor(private readonly raw: Duplex, remote: string) {
    this.remote = remote;
    raw.on("data", (chunk: Buffer) => this.onData(chunk));
    raw.on("close", () => this.finish());
    raw.on("error", () => this.finish());
  }

  onMessage(handler: (text: string) => void) {
    this.messageHandler = handler;
  }

  onClose(handler: () => void) {
    this.closeHandler = handler;
  }

  get isOpen() {
    return !this.closed;
  }

  send(text: string) {
    if (!this.closed) this.raw.write(frame(OP_TEXT, Buffer.from(text, "utf8")));
  }

  ping() {
    if (!this.closed) this.raw.write(frame(OP_PING, Buffer.alloc(0)));
  }

  /** Drops a connection that is dead (no close frame would ever be answered). */
  terminate() {
    this.finish();
  }

  close() {
    if (this.closed) return;
    try {
      this.raw.write(frame(OP_CLOSE, Buffer.alloc(0)));
      this.raw.end();
    } catch {
      /* already gone */
    }
    this.finish();
  }

  /** Bytes that arrived together with the upgrade request. */
  feed(chunk: Buffer) {
    if (chunk.length > 0) this.onData(chunk);
  }

  private finish() {
    if (this.closed) return;
    this.closed = true;
    this.raw.destroy();
    this.closeHandler();
  }

  private onData(chunk: Buffer) {
    this.lastHeardAt = Date.now();
    this.buffer = this.buffer.length ? Buffer.concat([this.buffer, chunk]) : chunk;
    for (;;) {
      if (this.buffer.length < 2) return;
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let length = b1 & 0x7f;
      let offset = 2;
      if (length === 126) {
        if (this.buffer.length < 4) return;
        length = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (length === 127) {
        if (this.buffer.length < 10) return;
        const big = this.buffer.readBigUInt64BE(2);
        if (big > BigInt(MAX_MESSAGE)) return this.close();
        length = Number(big);
        offset = 10;
      }
      if (length > MAX_MESSAGE) return this.close();
      const maskLength = masked ? 4 : 0;
      if (this.buffer.length < offset + maskLength + length) return;

      let payload = this.buffer.subarray(offset + maskLength, offset + maskLength + length);
      if (masked) {
        const mask = this.buffer.subarray(offset, offset + 4);
        const out = Buffer.allocUnsafe(length);
        for (let i = 0; i < length; i++) out[i] = payload[i] ^ mask[i & 3];
        payload = out;
      } else {
        payload = Buffer.from(payload);
      }
      this.buffer = this.buffer.subarray(offset + maskLength + length);
      this.onFrame(fin, opcode, payload);
      if (this.closed) return;
    }
  }

  private onFrame(fin: boolean, opcode: number, payload: Buffer) {
    if (opcode === OP_CLOSE) return this.close();
    if (opcode === OP_PING) {
      if (!this.closed) this.raw.write(frame(OP_PONG, payload));
      return;
    }
    if (opcode === OP_PONG) {
      this.answersPings = true;
      return;
    }
    if (opcode === OP_TEXT || opcode === OP_BINARY) {
      this.parts = [];
      this.partsSize = 0;
    } else if (opcode !== OP_CONT) {
      return;
    }
    this.parts.push(payload);
    this.partsSize += payload.length;
    if (this.partsSize > MAX_MESSAGE) return this.close();
    if (!fin) return;
    const text = Buffer.concat(this.parts).toString("utf8");
    this.parts = [];
    this.partsSize = 0;
    this.messageHandler(text);
  }
}

const isPrivate = (ip: string | undefined) =>
  !ip || /^(::1|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::ffff:(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|fc|fd)/i.test(ip);

/** The device's own address: the proxy's X-Forwarded-For when the connection comes from a proxy on this host or network. */
function clientAddress(directAddress: string | undefined, forwarded: string | string[] | undefined): string {
  const first = String(Array.isArray(forwarded) ? forwarded[0] : (forwarded ?? ""))
    .split(",")[0]
    .trim();
  return first && isPrivate(directAddress) ? first : (directAddress ?? "unknown").replace(/^::ffff:/, "");
}

/** Listens on `port` and hands each new WebSocket connection to `onConnection`. */
export function startMiniWsServer(
  port: number,
  onConnection: (socket: MiniSocket) => void,
  host = "0.0.0.0",
  /** Terminals set to a domain name send their JSON messages as `POST /pub/api`; the answer is the response body. */
  onHttp?: (body: string, address: string) => Promise<{ status: number; body: string }>
): Server {
  const server = createServer((req, res) => {
    if (onHttp && req.method === "POST" && (req.url ?? "").split("?")[0].startsWith("/pub/api")) {
      const address = clientAddress(req.socket.remoteAddress, req.headers["x-forwarded-for"]);
      const chunks: Buffer[] = [];
      let size = 0;
      let tooBig = false;
      req.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_MESSAGE) {
          tooBig = true;
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on("error", () => undefined);
      req.on("end", () => {
        if (tooBig) return;
        onHttp(Buffer.concat(chunks).toString("utf8"), address)
          .then((r) => {
            res.writeHead(r.status, { "Content-Type": "application/json" });
            res.end(r.body);
          })
          .catch(() => {
            res.writeHead(500, { "Content-Type": "application/json" });
            res.end('{"result":false,"reason":1}');
          });
      });
      return;
    }
    res.writeHead(426, { "Content-Type": "text/plain" });
    res.end("WebSocket connections only.");
  });
  server.on("upgrade", (req, socket: Duplex, head: Buffer) => {
    const key = req.headers["sec-websocket-key"];
    if (typeof key !== "string" || String(req.headers.upgrade ?? "").toLowerCase() !== "websocket") {
      socket.destroy();
      return;
    }
    const accept = createHash("sha1").update(key + GUID).digest("base64");
    socket.write(
      "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n"
    );
    const raw = socket as Duplex & { setNoDelay?: (v: boolean) => void; setKeepAlive?: (v: boolean, ms: number) => void };
    raw.setNoDelay?.(true);
    raw.setKeepAlive?.(true, 30_000);
    const mini = new MiniSocket(socket, clientAddress(req.socket.remoteAddress, req.headers["x-forwarded-for"]));
    onConnection(mini);
    mini.feed(head);
  });
  server.listen(port, host);
  return server;
}
