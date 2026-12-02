import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { DAYS, type HoursDay } from "./agencyRouting";

export function BusinessHoursFields({ hours, update }: { hours: HoursDay[]; update: (id: string, changes: Partial<HoursDay>) => void }) {
  return <div className="divide-y divide-border">
    {hours.map(day => {
      const name = DAYS[day.day_of_week];
      return <div key={day.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
        <Label className="flex min-h-11 items-center gap-2">
          <Switch aria-label={name + " open"} checked={day.is_open} onCheckedChange={is_open => update(day.id, { is_open })} />{name}
        </Label>
        {day.is_open ? <div className="flex flex-wrap items-center gap-2">
          <Input type="time" className="h-11 w-32 text-base sm:text-sm" aria-label={name + " opening time"} value={day.open_time}
            onChange={e => update(day.id, { open_time: e.target.value })} />
          <span className="text-xs text-muted-foreground">to</span>
          <Input type="time" className="h-11 w-32 text-base sm:text-sm" aria-label={name + " closing time"} value={day.close_time}
            onChange={e => update(day.id, { close_time: e.target.value })} />
        </div> : <span className="text-sm text-muted-foreground">Closed</span>}
      </div>;
    })}
  </div>;
}
