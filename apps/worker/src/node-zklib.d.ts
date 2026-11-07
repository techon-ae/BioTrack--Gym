declare module "node-zklib" {
  interface AttendanceRecord {
    userSn?: number;
    deviceUserId: string | number;
    /** Built from the device's wall-clock fields in the server's local time zone. */
    recordTime: Date;
  }

  export default class ZKLib {
    constructor(ip: string, port: number, timeoutMs: number, inportMs?: number);
    createSocket(): Promise<void>;
    getAttendances(): Promise<{ data: AttendanceRecord[] }>;
    disconnect(): Promise<void>;
  }
}
