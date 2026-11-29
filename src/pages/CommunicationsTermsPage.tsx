import { useEffect } from "react";
import { Link } from "react-router-dom";
import Logo from "@/components/shared/Logo";
import { agreementText, agreementVersion } from "@/lib/communicationsAgreement";

export default function CommunicationsTermsPage() {
  useEffect(() => {
    const previous = document.title;
    document.title = "Communications Terms | AgentFlow";
    return () => { document.title = previous; };
  }, []);
  return (
    <main className="mx-auto min-h-screen max-w-2xl space-y-6 bg-background px-5 py-12 text-foreground">
      <Link to="/" aria-label="AgentFlow home" className="inline-flex rounded-sm focus-visible:ring-2 focus-visible:ring-ring">
        <Logo />
      </Link>
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">AgentFlow Communications Terms</h1>
        <p className="text-sm text-muted-foreground">Version {agreementVersion}</p>
      </header>
      <p className="leading-7">{agreementText}</p>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Permission for each contact</h2>
        <p className="leading-7">Your agreement covers outreach that you initiate or authorize through AgentFlow.
          Keep the evidence of the recipient’s permission for the channel and purpose in your agency’s records and provide it on request.
          Adding or importing a lead or accepting these terms does not establish recipient consent.</p>
      </section>
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Recipient preferences</h2>
        <p className="leading-7">Honor email unsubscribes, text opt-outs, Do Not Call requests and requests to stop all contact.
          These preferences also apply to automated outreach. Follow the scope of the recipient’s request and applicable law and provider rules.</p>
      </section>
      <Link to="/terms" className="inline-block rounded-sm text-sm font-medium underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-ring">
        AgentFlow Terms of Service
      </Link>
    </main>
  );
}
