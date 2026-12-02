export type TrustNumberRow = {
  id: string;
  phone_number: string;
  friendly_name?: string | null;
  shaken_stir_attestation?: string | null;
  attestation_level?: string | null;
  trust_hub_status?: string | null;
  status?: string | null;
  twilio_sid?: string | null;
};
