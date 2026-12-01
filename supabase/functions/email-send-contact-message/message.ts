import { gmailMessage, validMailbox } from "../_shared/automations/gmail.ts";

interface Message {
  id: string;
  from: string;
  to: string;
  subject: string;
  body: string;
}

export function manualGmailMessage(message: Message, projectUrl: string, recipientToken: string): string {
  if (!validMailbox(message.from) || !validMailbox(message.to)) {
    throw new Error("Invalid connected mailbox or contact address.");
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(recipientToken)) {
    throw new Error("Recipient email preferences are unavailable.");
  }
  const unsubscribe = new URL("/functions/v1/automation-provider-receipt", projectUrl);
  unsubscribe.searchParams.set("unsubscribe", recipientToken);
  return gmailMessage(message.id, { from_email: message.from, reply_to: message.from },
    message.to, message.subject, message.body, unsubscribe.href);
}
