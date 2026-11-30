import { BadRequestException } from "@nestjs/common";
import { MANUAL_PUNCH_STATES, REQUEST_TYPE_LABEL, RequestType, isRealDate, type AssistantAction, type AssistantDraft } from "@biometric/shared";
import { leaveKind, oneOf, optionalDate, text } from "../tool-args";
import { dateParam, isEmployee, type Tool } from "./tool";

// Reads and writes nothing: it only puts a button under the answer for the person to press.

const TYPES = Object.values(RequestType);
const MAX_REASON = 500;

/** "YYYY-MM-DDTHH:mm", the shape the request form takes. */
function optionalMoment(value: unknown): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const match = typeof value === "string" ? /^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d$/.exec(value) : null;
  if (!match || !isRealDate(match[1])) throw new BadRequestException("Enter times as YYYY-MM-DDTHH:mm.");
  return value as string;
}

const buttonOf = (_user: unknown, result: unknown) => (result as { button: AssistantAction }).button;

export function actionTools(): Tool[] {
  return [
    {
      declaration: {
        name: "open_request_form",
        description:
          "Prepares the user's OWN request form (leave, overtime, manual punch, training or shift change) with what they said, behind a button. Sends and saves nothing.",
        parameters: {
          type: "object",
          properties: {
            type: { type: "string", enum: TYPES },
            leaveKind: { type: "string", description: "Leave only, for example SICK or ANNUAL. Leave out if not said" },
            firstDay: { ...dateParam, description: "Leave and shift change: first day, YYYY-MM-DD" },
            lastDay: { ...dateParam, description: "Leave and shift change: last day, YYYY-MM-DD" },
            punchTime: { type: "string", description: "Manual punch: YYYY-MM-DDTHH:mm" },
            punchState: { type: "string", enum: MANUAL_PUNCH_STATES },
            startAt: { type: "string", description: "Overtime and training: YYYY-MM-DDTHH:mm" },
            endAt: { type: "string", description: "Overtime and training: YYYY-MM-DDTHH:mm" },
            reason: { type: "string", description: "Only if the user gave one" },
          },
          required: ["type"],
        },
      },
      label: "Preparing the form",
      allowed: isEmployee,
      run: async (_user, a) => {
        const type = oneOf(a.type, TYPES);
        if (!type) throw new BadRequestException(`Use one of these types: ${TYPES.join(", ")}.`);
        const firstDay = optionalDate(a.firstDay);
        const said: AssistantDraft = {
          type,
          leaveType: type === "LEAVE" ? leaveKind(a.leaveKind) : undefined,
          startDate: firstDay,
          endDate: optionalDate(a.lastDay) ?? firstDay,
          punchTime: optionalMoment(a.punchTime),
          punchState: oneOf(a.punchState, MANUAL_PUNCH_STATES),
          startAt: optionalMoment(a.startAt),
          endAt: optionalMoment(a.endAt),
          reason: text(a.reason, MAX_REASON),
        };
        // Only what was said is set, so the form keeps its own starting values for the rest.
        const draft = Object.fromEntries(Object.entries(said).filter(([, value]) => value !== undefined)) as AssistantDraft;
        const button: AssistantAction = { kind: "request", draft, title: `Open the ${REQUEST_TYPE_LABEL[type].toLowerCase()} form` };
        return { button, note: "Nothing has been sent. The person opens the form with the button, checks it and sends it." };
      },
      action: buttonOf,
    },
  ];
}
