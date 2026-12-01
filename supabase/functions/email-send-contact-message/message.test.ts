import assert from "node:assert/strict";
import { manualGmailMessage } from "./message.ts";

const token = "bbbbbbbb-bbbb-4bbb-abbb-bbbbbbbbbbbb";
const origin = "https://test.example";
const message = {
  id: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa", from: "agent@example.invalid", to: "lead@example.invalid",
  subject: "Your appointment", body: "Hi Zoë,\nSee you tomorrow.",
};
function decode(value: string) {
  return new TextDecoder().decode(Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0)));
}

Deno.test("manual Gmail delivers the same opaque agency unsubscribe capability in its body and one-click headers", () => {
  const url = origin + "/functions/v1/automation-provider-receipt?unsubscribe=" + token;
  const mime = decode(manualGmailMessage(message, origin + "/ignored?untrusted=input", token));
  const [headers, body] = mime.split("\r\n\r\n");
  assert.ok(headers.includes("List-Unsubscribe: <" + url + ">"));
  assert.ok(headers.includes("List-Unsubscribe-Post: List-Unsubscribe=One-Click"));
  assert.ok(headers.includes("To: " + message.to + "\r\n"));
  assert.ok(decode(body).endsWith("Hi Zoë,\r\nSee you tomorrow.\r\n\r\nUnsubscribe: " + url));
  assert.doesNotMatch(url, /lead@|agent@/);
});
Deno.test("manual Gmail refuses a missing or malformed capability and malformed mailbox", () => {
  for (const invalid of ["", "not-a-token", token + "\r\nTo: other@example.invalid"]) {
    assert.throws(() => manualGmailMessage(message, origin, invalid));
  }
  assert.throws(() => manualGmailMessage({ ...message, from: "x@example.invalid\r\nCc: x" }, origin, token));
});
