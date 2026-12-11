// Import-map replacement for Resend. Record the attempt before simulating a failure.
type Message = { from: string; to: string[]; subject: string; html: string; text: string };
export type Delivery = "sent" | "rejected" | "threw";
export const attempts: Message[] = [];
let result: Delivery = "sent";

export function setDelivery(value: Delivery) {
  result = value;
}

export class Resend {
  constructor(key: string) {
    if (key !== "synthetic-mail-only") throw new Error("Expected a synthetic mail key");
  }

  emails = {
    send(message: Message) {
      attempts.push(message);
      if (result === "threw") throw new Error("Synthetic delivery exception");
      return Promise.resolve({
        error: result === "rejected" ? { message: "Synthetic rejection" } : null,
      });
    },
  };
}
