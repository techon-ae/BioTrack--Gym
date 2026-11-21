import React from "react";
import { REQUEST_MODULE, type RequestType } from "@biometric/shared";
import type { CanFn } from "../../auth/lib/permissions";
import { RequestTypeTab } from "./RequestTypeTab";

/** One request type (manual log, overtime or training) as its own page, with approve, reject and revoke. */
export const RequestTypeView: React.FC<{ can: CanFn; type: RequestType }> = ({ can, type }) => {
  const module = REQUEST_MODULE[type];
  return (
    <RequestTypeTab
      type={type}
      mine={false}
      rights={{ create: can(module, "create"), decide: can(module, "update"), revoke: can(module, "delete") }}
    />
  );
};
