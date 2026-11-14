declare module "node-zklib" {
  interface AttendanceRecord {
    userSn?: number;
    deviceUserId: string | number;
    /** Built from the device's wall-clock fields in the server's local time zone. */
    recordTime: Date;
  }

  interface UserRecord {
    uid: number;
    role: number;
    password: string;
    name: string;
    cardno: number;
    userId: string;
  }

  interface ZKLibTCP {
    socket: import("net").Socket | null;
    sessionId: number;
    replyId: number;
    getInfo(): Promise<{ userCounts: number; logCounts: number; logCapacity: number }>;
    freeData(): Promise<unknown>;
    /** Resolves with the raw reply: `data` is a 4-byte length header followed by the payload. */
    readWithBuffer(request: Buffer): Promise<{ data: Buffer }>;
    /** Sends one command; resolves with the reply, whose first 2 bytes are the reply code (2000 = OK). */
    executeCmd(command: number, data: Buffer | string): Promise<Buffer>;
  }

  export default class ZKLib {
    constructor(ip: string, port: number, timeoutMs: number, inportMs?: number);
    /** "tcp" or "udp" once createSocket() succeeded. */
    connectionType: "tcp" | "udp" | null;
    zklibTcp: ZKLibTCP;
    createSocket(): Promise<void>;
    getAttendances(): Promise<{ data: AttendanceRecord[] }>;
    getUsers(): Promise<{ data: UserRecord[] }>;
    disconnect(): Promise<void>;
  }
}

declare module "node-zklib/utils" {
  export function createTCPHeader(command: number, sessionId: number, replyId: number, data: Buffer | string): Buffer;
}

declare module "node-zklib/constants" {
  export const REQUEST_DATA: { GET_ATTENDANCE_LOGS: Buffer; GET_USERS: Buffer };
}
