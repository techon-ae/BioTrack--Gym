// Salary formulas, after ZKBio Time's Payroll > Formula. A formula is parsed into a tree and worked
// out by walking it: it is never run as code, and it can only name the variables listed here.

export const FORMULA_KINDS = ["OVERTIME", "EXCEPTION", "LEAVE", "INCREASE", "DEDUCTION"] as const;
export type FormulaKind = (typeof FORMULA_KINDS)[number];

export const FORMULA_KIND_LABELS: Record<FormulaKind, string> = {
  OVERTIME: "Overtime",
  EXCEPTION: "Late, early or absence",
  LEAVE: "Leave",
  INCREASE: "Fixed increase",
  DEDUCTION: "Fixed deduction",
};

export const FORMULA_EFFECTS = ["ADD", "SUBTRACT"] as const;
export type FormulaEffect = (typeof FORMULA_EFFECTS)[number];

export const FORMULA_EFFECT_LABELS: Record<FormulaEffect, string> = { ADD: "Adds to pay", SUBTRACT: "Takes from pay" };

/** Only a leave formula can go either way; the kind decides for the others. */
export function formulaEffect(kind: FormulaKind, chosen?: FormulaEffect | null): FormulaEffect {
  if (kind === "LEAVE") return chosen ?? "SUBTRACT";
  return kind === "OVERTIME" || kind === "INCREASE" ? "ADD" : "SUBTRACT";
}

export interface FormulaVariable {
  name: string;
  label: string;
  /** The figure used when trying a formula on screen. */
  sample: number;
  /** Set for a variable only one kind of formula has. */
  onlyFor?: FormulaKind;
}

export const FORMULA_VARIABLES: readonly FormulaVariable[] = [
  { name: "basic_salary", label: "Basic salary", sample: 6000 },
  { name: "calendar_days", label: "Days in the period", sample: 30 },
  { name: "working_days", label: "Days with a shift", sample: 22 },
  { name: "payable_days", label: "Payable days", sample: 29 },
  { name: "present_days", label: "Days present", sample: 20 },
  { name: "half_days", label: "Half days", sample: 0 },
  { name: "absent_days", label: "Days absent", sample: 1 },
  { name: "unpaid_leave_days", label: "Unpaid leave days", sample: 0 },
  { name: "holiday_days", label: "Holidays", sample: 1 },
  { name: "weekend_days", label: "Weekend days", sample: 8 },
  { name: "required_hours", label: "Required hours", sample: 176 },
  { name: "worked_hours", label: "Worked hours", sample: 170 },
  { name: "late_hours", label: "Late hours to deduct", sample: 2 },
  { name: "early_hours", label: "Early out hours to deduct", sample: 1 },
  { name: "overtime_hours", label: "Overtime hours", sample: 10 },
  { name: "ot1_hours", label: "Overtime level 1 hours", sample: 8 },
  { name: "ot2_hours", label: "Overtime level 2 hours", sample: 2 },
  { name: "ot3_hours", label: "Overtime level 3 hours", sample: 0 },
  { name: "leave_days", label: "Days of this leave type", sample: 2, onlyFor: "LEAVE" },
];

export const formulaVariables = (kind: FormulaKind): FormulaVariable[] =>
  FORMULA_VARIABLES.filter((v) => !v.onlyFor || v.onlyFor === kind);

export const MAX_FORMULA_LENGTH = 500;
export const MAX_FORMULA_NAME_LENGTH = 60;

type Operator = "+" | "-" | "*" | "/" | "<" | ">" | "<=" | ">=";

export type FormulaNode =
  | { type: "number"; value: number }
  | { type: "variable"; name: string }
  | { type: "negate"; of: FormulaNode }
  | { type: "operation"; op: Operator; left: FormulaNode; right: FormulaNode }
  | { type: "call"; fn: "min" | "max"; args: FormulaNode[] };

export type ParsedFormula = { ok: true; node: FormulaNode } | { ok: false; error: string };
export type FormulaResult = { ok: true; value: number } | { ok: false; error: string };

class FormulaError extends Error {}

const TOKEN = /\s*(?:(\d+(?:\.\d+)?)|([A-Za-z_][A-Za-z0-9_]*)|(<=|>=|[-+*/(),<>]))/y;

function tokenize(text: string): string[] {
  const tokens: string[] = [];
  const source = text.trimEnd();
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < source.length) {
    const from = TOKEN.lastIndex;
    const match = TOKEN.exec(source);
    if (!match) throw new FormulaError(`"${source.slice(from).trim()[0]}" cannot be used in a formula.`);
    tokens.push((match[1] ?? match[2] ?? match[3]).toLowerCase());
  }
  return tokens;
}

/** comparison > sum > product > sign > value, so `*` binds before `+`. */
function parseTokens(tokens: string[], allowed: ReadonlySet<string>): FormulaNode {
  let at = 0;
  const peek = () => tokens[at];
  const expect = (token: string) => {
    if (tokens[at] !== token) throw new FormulaError(`A "${token}" is missing.`);
    at += 1;
  };

  const comparison = (): FormulaNode => {
    const left = sum();
    const op = peek();
    if (op !== "<" && op !== ">" && op !== "<=" && op !== ">=") return left;
    at += 1;
    return { type: "operation", op, left, right: sum() };
  };
  const sum = (): FormulaNode => {
    let node = product();
    for (let op = peek(); op === "+" || op === "-"; op = peek()) {
      at += 1;
      node = { type: "operation", op, left: node, right: product() };
    }
    return node;
  };
  const product = (): FormulaNode => {
    let node = signed();
    for (let op = peek(); op === "*" || op === "/"; op = peek()) {
      at += 1;
      node = { type: "operation", op, left: node, right: signed() };
    }
    return node;
  };
  const signed = (): FormulaNode => {
    if (peek() !== "-") return value();
    at += 1;
    return { type: "negate", of: signed() };
  };
  const value = (): FormulaNode => {
    const token = tokens[at];
    if (token === undefined) throw new FormulaError("The formula ends too soon.");
    at += 1;
    if (/^\d/.test(token)) return { type: "number", value: Number(token) };
    if (token === "(") {
      const inner = comparison();
      expect(")");
      return inner;
    }
    if (token === "min" || token === "max") {
      expect("(");
      const args = [comparison()];
      while (peek() === ",") {
        at += 1;
        args.push(comparison());
      }
      expect(")");
      if (args.length < 2) throw new FormulaError(`${token} needs two or more values, separated by commas.`);
      return { type: "call", fn: token, args };
    }
    if (/^[a-z_]/.test(token)) {
      if (!allowed.has(token)) throw new FormulaError(`"${token}" is not a variable you can use here.`);
      return { type: "variable", name: token };
    }
    throw new FormulaError(`"${token}" is in the wrong place.`);
  };

  const node = comparison();
  if (at < tokens.length) throw new FormulaError(`"${tokens[at]}" is in the wrong place.`);
  return node;
}

/** Reads a formula of one kind, or says in plain words what is wrong with it. */
export function parseFormula(text: string, kind: FormulaKind): ParsedFormula {
  if (!text.trim()) return { ok: false, error: "Enter a formula." };
  if (text.length > MAX_FORMULA_LENGTH) return { ok: false, error: `Keep the formula under ${MAX_FORMULA_LENGTH} characters.` };
  try {
    const allowed = new Set(formulaVariables(kind).map((v) => v.name));
    return { ok: true, node: parseTokens(tokenize(text), allowed) };
  } catch (err) {
    if (err instanceof FormulaError) return { ok: false, error: err.message };
    throw err;
  }
}

function walk(node: FormulaNode, values: ReadonlyMap<string, number>): number {
  switch (node.type) {
    case "number":
      return node.value;
    case "variable": {
      const found = values.get(node.name);
      if (found === undefined) throw new FormulaError(`There is no figure for ${node.name}.`);
      return found;
    }
    case "negate":
      return -walk(node.of, values);
    case "call":
      return Math[node.fn](...node.args.map((a) => walk(a, values)));
    case "operation": {
      const left = walk(node.left, values);
      const right = walk(node.right, values);
      switch (node.op) {
        case "+":
          return left + right;
        case "-":
          return left - right;
        case "*":
          return left * right;
        case "/":
          if (right === 0) throw new FormulaError("The formula divides by zero.");
          return left / right;
        case "<":
          return Number(left < right);
        case ">":
          return Number(left > right);
        case "<=":
          return Number(left <= right);
        case ">=":
          return Number(left >= right);
      }
    }
  }
}

/** Works a parsed formula out. A comparison counts as 1 when true and 0 when not. Not rounded. */
export function evaluateFormula(node: FormulaNode, values: Readonly<Record<string, number>>): FormulaResult {
  try {
    const value = walk(node, new Map(Object.entries(values)));
    return Number.isFinite(value) ? { ok: true, value } : { ok: false, error: "The result is not a usable number." };
  } catch (err) {
    if (err instanceof FormulaError) return { ok: false, error: err.message };
    throw err;
  }
}

/** A formula tried with the sample figures, for the Check line while typing. */
export function tryFormula(text: string, kind: FormulaKind): FormulaResult {
  const parsed = parseFormula(text, kind);
  if (!parsed.ok) return parsed;
  return evaluateFormula(parsed.node, Object.fromEntries(formulaVariables(kind).map((v) => [v.name, v.sample])));
}

export interface PayrollFormula {
  id: string;
  name: string;
  kind: FormulaKind;
  effect: FormulaEffect;
  /** Only for a leave formula. */
  leaveType: string | null;
  expression: string;
  remarks: string | null;
}

/** The most people one save can change, and the most formulas one person can have. */
export const MAX_STRUCTURE_PEOPLE = 200;
export const MAX_STRUCTURE_FORMULAS = 50;

/**
 * Whether one person can have these formulas together: two for the same leave type would count the
 * same days twice. Several overtime or increase formulas are fine.
 */
export function structureProblem(formulas: readonly Pick<PayrollFormula, "kind" | "leaveType" | "name">[]): string | null {
  const byType = new Map<string, string>();
  for (const f of formulas) {
    if (f.kind !== "LEAVE" || !f.leaveType) continue;
    const other = byType.get(f.leaveType);
    if (other) return `"${other}" and "${f.name}" are for the same leave type. Choose one of them.`;
    byType.set(f.leaveType, f.name);
  }
  return null;
}
