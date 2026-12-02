import { useRef, useState, type MouseEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { PHONE_SYSTEM_DESTINATIONS, type PhoneSystemView } from "@/config/settingsConfig";

interface NavigationProps {
  view: PhoneSystemView;
  canManageTexting: boolean;
  onNavigate: (view: PhoneSystemView) => void;
}

export function PhoneSystemNavigation({ view, canManageTexting, onNavigate }: NavigationProps) {
  const [searchParams] = useSearchParams();
  const [toolsOpen, setToolsOpen] = useState(false);
  const toolTrigger = useRef<HTMLButtonElement>(null);
  const focusedTriggerOnSelect = useRef(false);
  const destinations = PHONE_SYSTEM_DESTINATIONS.map(destination => ({
    label: destination.label,
    views: destination.views.filter(item => item.slug !== "a2p-registration" || canManageTexting || item.slug === view),
  }));
  const current = destinations.find(destination => destination.views.some(item => item.slug === view))!;

  function linkProps(slug: PhoneSystemView, selected: boolean, inMenu = false) {
    const params = new URLSearchParams(searchParams);
    params.set("section", slug);
    return {
      to: { search: params.toString() },
      "aria-current": selected ? "page" as const : undefined,
      onClick(event: MouseEvent<HTMLAnchorElement>) {
        if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (inMenu) {
          // The menu item unmounts. Give a pending discard dialog a stable opener.
          toolTrigger.current?.focus();
          focusedTriggerOnSelect.current = true;
          setToolsOpen(false);
        }
        onNavigate(slug);
      },
    };
  }

  function link(slug: PhoneSystemView, label: string, selected: boolean, primary: boolean) {
    return (
      <Link
        key={slug}
        {...linkProps(slug, selected)}
        className={cn(
          "inline-flex min-h-10 items-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          primary ? "px-4" : "px-3",
          selected ? (primary ? "bg-accent text-foreground" : "bg-muted text-foreground")
            : "text-muted-foreground hover:bg-muted hover:text-foreground",
        )}
      >
        {label}
      </Link>
    );
  }

  return (
    <div className="min-w-0">
      <div className="relative lg:hidden">
        <select
          aria-label="Phone System section"
          value={view}
          onChange={event => onNavigate(event.target.value as PhoneSystemView)}
          className="h-11 w-full appearance-none rounded-md border border-input bg-background px-3 pr-10 text-base font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {destinations.map(destination => (
            <optgroup key={destination.label} label={destination.label}>
              {destination.views.map((item, index) => (
                <option key={item.slug} value={item.slug}>
                  {index === 0 ? destination.label : item.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-3.5 h-4 w-4 text-muted-foreground" />
      </div>
      <nav aria-label="Phone System sections" className="hidden items-center gap-2 border-b border-border pb-3 lg:flex">
        {destinations.map(destination =>
          link(destination.views[0].slug, destination.label, destination.label === current.label, true))}
        {current.label === "Numbers" && (
          <DropdownMenu open={toolsOpen} onOpenChange={setToolsOpen} modal={false}>
            <DropdownMenuTrigger asChild>
              <Button ref={toolTrigger} variant="ghost" className="ml-auto shrink-0 text-muted-foreground">
                Number tools <ChevronDown aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" aria-label="Number tools" className="min-w-44"
              onCloseAutoFocus={event => {
                if (focusedTriggerOnSelect.current) event.preventDefault();
                focusedTriggerOnSelect.current = false;
              }}>
              {current.views.map(item => (
                <DropdownMenuItem key={item.slug} asChild>
                  <Link {...linkProps(item.slug, item.slug === view, true)} className="min-h-10 cursor-pointer gap-3">
                    {item.label}
                    {item.slug === view && <Check aria-hidden="true" className="ml-auto h-4 w-4 text-primary" />}
                  </Link>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </nav>
      {current.label !== "Numbers" && (
        <nav aria-label={current.label + " tools"} className="mt-3 hidden flex-wrap items-center gap-1 lg:flex">
          {current.views.map(item => link(item.slug, item.label, item.slug === view, false))}
        </nav>
      )}
    </div>
  );
}
