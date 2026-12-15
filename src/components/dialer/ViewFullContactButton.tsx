import { ArrowUpRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import type { QuickCallContact } from "@/lib/dialerRecentCalls";

const target = z.object({ id: z.string().uuid(), type: z.enum(["lead", "client", "recruit"]) });
const routes = { lead: "/leads/", client: "/clients/", recruit: "/recruits/" };

type Props = {
  contact: Omit<QuickCallContact, "phone">;
  onOpen: () => void;
  disabled?: boolean;
};

// A separate button, never nested in a result whose primary action may immediately dial.
export function ViewFullContactButton({ contact, onOpen, disabled }: Props) {
  const navigate = useNavigate();
  const parsed = target.safeParse(contact);
  if (!parsed.success) return null;
  const { type, id } = parsed.data;
  const name = [contact.first_name, contact.last_name].filter(Boolean).join(" ");
  return (
    <Button
      type="button"
      variant="link"
      disabled={disabled}
      aria-label={`View Full Contact for ${type} ${name}`.trim()}
      className="h-11 shrink-0 gap-1 px-1.5 text-xs text-badge-info-text underline sm:h-10 [&_svg]:size-3.5"
      onClick={() => {
        navigate(routes[type] + id);
        onOpen();
      }}
    >
      View Full Contact <ArrowUpRight aria-hidden="true" />
    </Button>
  );
}
