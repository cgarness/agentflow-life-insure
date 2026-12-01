import type { EmailSender } from "@/lib/automation-channels";

export function emailSenderLabel(sender: EmailSender): string {
  return sender.from_email.toLowerCase() === sender.reply_to.toLowerCase()
    ? sender.from_email
    : sender.from_email + " · Reply to " + sender.reply_to;
}
