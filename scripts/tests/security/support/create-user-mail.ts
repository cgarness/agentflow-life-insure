// Offline Resend substitute. Record the attempt even when delivery is indeterminate.
type Message = { from: string; to: string[]; subject: string; html: string; text: string };
export type Delivery =
  | "sent"
  | "rejected"
  | "threw"
  | "missingId"
  | "blankId"
  | "missingError"
  | "conflicting"
  | "wrongType";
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
    send(message: Message): Promise<{ data: { id?: unknown } | null; error?: { message: string } | null }> {
      attempts.push(message);
      const data = { id: "synthetic-provider-id" };
      const error = { message: "synthetic-private-rejection" };
      switch (result) {
        case "sent":
          return Promise.resolve({ data, error: null });
        case "rejected":
          return Promise.resolve({ data: null, error });
        case "threw":
          throw new Error("synthetic-private-exception");
        case "missingId":
          return Promise.resolve({ data: {}, error: null });
        case "blankId":
          return Promise.resolve({ data: { id: "  " }, error: null });
        case "wrongType":
          return Promise.resolve({ data: { id: 42 }, error: null });
        case "missingError":
          return Promise.resolve({ data });
        case "conflicting":
          return Promise.resolve({ data, error });
      }
    },
  };
}
