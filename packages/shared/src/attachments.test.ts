import { test } from "node:test";
import assert from "node:assert/strict";
import { attachmentType, safeFileName } from "./attachments.ts";

const bytes = (...b: number[]) => new Uint8Array(b);

test("type comes from the first bytes", () => {
  assert.equal(attachmentType(bytes(0x25, 0x50, 0x44, 0x46, 0x2d, 0x31)), "application/pdf");
  assert.equal(attachmentType(bytes(0xff, 0xd8, 0xff, 0xe0)), "image/jpeg");
  assert.equal(attachmentType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)), "image/png");
  assert.equal(attachmentType(bytes(0x4d, 0x5a, 0x90)), null);
  assert.equal(attachmentType(bytes()), null);
});

test("file names are cleaned", () => {
  assert.equal(safeFileName("..\\..\\sick note.pdf"), "sick note.pdf");
  assert.equal(safeFileName('a"<b>.png'), "ab.png");
  assert.equal(safeFileName("../"), "attachment");
  const long = safeFileName(`${"x".repeat(300)}.pdf`);
  assert.equal(long.length, 150);
  assert.ok(long.endsWith(".pdf"));
});
