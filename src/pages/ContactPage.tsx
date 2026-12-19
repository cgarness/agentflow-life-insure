import { useLayoutEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, MailOpen } from "lucide-react";
import Logo from "@/components/shared/Logo";
import MarketingFooter from "@/components/marketing/MarketingFooter";

export default function ContactPage() {
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
          <Link to="/landing" aria-label="AgentFlow home"><Logo /></Link>
          <Link className="text-sm font-medium text-muted-foreground hover:text-foreground" to="/pricing">Pricing</Link>
        </div>
      </header>
      <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-start justify-center px-6 py-16">
        <div className="mb-6 rounded-xl bg-primary/10 p-3 text-primary">
          <MailOpen className="size-7" aria-hidden="true" />
        </div>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">AgentFlow is available by invitation</h1>
        <p className="mt-4 leading-7 text-muted-foreground">
          To join your agency, open the link in your invitation email. If you need a link, ask your agency administrator.
        </p>
        <p className="mt-3 leading-7 text-muted-foreground">
          We’re currently unable to accept new agency inquiries through this website.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-4">
          <span className="text-sm">Already have an account?</span>
          <Link className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90" to="/login">
            Sign in <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
