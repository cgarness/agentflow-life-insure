// The signed-in Dashboard and Sheets fixtures represent existing users who accepted these terms.
export function acceptedAgreementStatus(actorId, organizationId) {
  return {
    actor_id: actorId,
    organization_id: organizationId,
    version: "2026-11-28.1",
    terms_text: "I agree to the AgentFlow Communications Terms. For every lead I contact through AgentFlow, personally or through automations, I confirm that I have the permission required for the channel and purpose of that contact, including written consent when required. I will keep proof of permission, provide it on request, honor opt-outs and Do Not Call requests, and follow applicable laws and provider rules for email, text messages, and phone calls.",
    inactive: false,
    refresh_required: false,
    accepted: true,
    accepted_at: "2026-11-28T18:00:00Z",
  };
}
