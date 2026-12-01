import type { Request } from "express";

export const MOBILE_APP_OFF_MESSAGE = "The phone app is not switched on for your company. Please contact your provider.";

/** The request says it comes from the phone app (it sends `X-Client: mobile`). */
export const isMobileClient = (req: Request | undefined): boolean => req?.headers["x-client"] === "mobile";
