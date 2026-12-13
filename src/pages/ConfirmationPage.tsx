import React from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowRight, Mail, MailCheck, MailWarning } from "lucide-react";
import { z } from "zod";
import AuthShell from "@/components/auth/AuthShell";
import AuthStatusState from "@/components/auth/AuthStatusState";
import AuthPrimaryButton from "@/components/auth/AuthPrimaryButton";

// History state is display-only. Old links and malformed state must never
// imply that an account was created or that a message was delivered.
const handoff = z.object({
  email: z.string().email(),
  delivery: z.enum(["accepted", "unconfirmed", "unknown"]),
}).strict();

const ConfirmationPage: React.FC = () => {
  const { state } = useLocation();
  const parsed = handoff.safeParse(state);
  const { email, delivery } = parsed.success ? parsed.data : {};
  const address = <span className="break-words font-medium text-slate-100">{email}</span>;
  const needsHelp = delivery === "unconfirmed" || delivery === "unknown";

  let title = "Verify your email";
  let description = <>If you received a verification email from AgentFlow, open the link to activate your account.</>;
  if (delivery === "accepted") {
    description = <>We requested a verification email for {address}. Check your inbox and open the link to activate your account.</>;
  } else if (delivery === "unconfirmed") {
    title = "Check for a verification email";
    description = <>Your account was created, but we couldn’t confirm that the email was sent. Check the inbox and spam folder for {address}.</>;
  } else if (delivery === "unknown") {
    title = "We couldn’t confirm your signup";
    description = <>Check the inbox and spam folder for {address}. If a verification email arrives, open the link to activate your account.</>;
  }

  return (
    <AuthShell>
      <AuthStatusState
        live
        icon={needsHelp ? MailWarning : delivery === "accepted" ? MailCheck : Mail}
        tone={needsHelp ? "warning" : "info"}
        title={title}
        description={description}
      >
        <p className="text-sm text-slate-300">
          {needsHelp
            ? "If you can’t find the link, contact your agency administrator. Don’t sign up again."
            : "No email? Check your spam folder or contact your agency administrator."}
        </p>
        <AuthPrimaryButton asChild>
          <Link to="/login">
            Back to login <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </AuthPrimaryButton>
      </AuthStatusState>
    </AuthShell>
  );
};

export default ConfirmationPage;
