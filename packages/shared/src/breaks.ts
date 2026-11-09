/**
 * Rules for attaching breaks to a time table (pure functions, shared by the API and the web app).
 *
 *  - A break must lie fully inside the working hours.
 *  - A night time table works in two pieces (start..midnight and midnight..end), and a break
 *    never crosses midnight (that is entered as two breaks), so it must sit in one piece.
 *  - Two breaks inside one time table must not overlap (touching ends are fine).
 *
 * Times are "HH:MM" local clock times.
 */

export interface BreakWindow {
  startTime: string;
  endTime: string;
}

export interface NamedBreakWindow extends BreakWindow {
  name: string;
}

export interface WorkingHours {
  startTime: string;
  endTime: string;
  crossesMidnight: boolean;
}

const minutes = (t: string): number => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

/** Does the break lie fully inside the working hours? */
export function breakFitsTimeTable(b: BreakWindow, hours: WorkingHours): boolean {
  const bs = minutes(b.startTime);
  const be = minutes(b.endTime);
  const ts = minutes(hours.startTime);
  const te = minutes(hours.endTime);
  if (!hours.crossesMidnight) return bs >= ts && be <= te;
  // Night table: working time is [start, midnight) and [midnight, end]. A break that does not
  // cross midnight is inside when it sits in the evening piece or in the morning piece.
  return bs >= ts || be <= te;
}

/** Position on the working-day axis: on a night table, early-morning times come after midnight. */
function onWorkingDayAxis(t: string, hours: WorkingHours): number {
  const m = minutes(t);
  return hours.crossesMidnight && m < minutes(hours.startTime) ? m + 1440 : m;
}

/** Do two breaks overlap inside the same time table? Touching ends (13:00 and 13:00) do not. */
export function breaksOverlap(a: BreakWindow, b: BreakWindow, hours: WorkingHours): boolean {
  const as = onWorkingDayAxis(a.startTime, hours);
  const ae = onWorkingDayAxis(a.endTime, hours);
  const bs = onWorkingDayAxis(b.startTime, hours);
  const be = onWorkingDayAxis(b.endTime, hours);
  return as < be && bs < ae;
}

const label = (b: NamedBreakWindow) => `"${b.name}" (${b.startTime}-${b.endTime})`;

/** Human-readable problems for a set of breaks on a time table; empty when everything is fine. */
export function findBreakProblems(hours: WorkingHours, breaks: NamedBreakWindow[]): string[] {
  const problems: string[] = [];
  for (const b of breaks) {
    if (!breakFitsTimeTable(b, hours)) {
      problems.push(
        `Break ${label(b)} is outside the working hours ${hours.startTime}-${hours.endTime}.`
      );
    }
  }
  for (let i = 0; i < breaks.length; i++) {
    for (let j = i + 1; j < breaks.length; j++) {
      if (breaksOverlap(breaks[i], breaks[j], hours)) {
        problems.push(`Breaks ${label(breaks[i])} and ${label(breaks[j])} overlap.`);
      }
    }
  }
  return problems;
}
