import { createContext } from "react";

export interface ContactCallerCampaign {
  /** Expected group for this lead. Null means the campaign uses the agency pool. */
  groupId: string | null;
  localPresenceEnabled: boolean;
}

export interface ContactCallerRouting {
  resolveContactLocalCaller(phone: string, eligibleNumbers: readonly string[], campaign?: ContactCallerCampaign): Promise<string>;
  getContactCallerRole(numberId: string, number: string, campaign?: ContactCallerCampaign): "agency" | "personal" | null;
}

export const ContactCallerRoutingContext = createContext<ContactCallerRouting | null>(null);
