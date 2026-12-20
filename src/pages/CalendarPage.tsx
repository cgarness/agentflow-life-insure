import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { format, addMonths, subMonths, addWeeks, subWeeks, addDays, subDays } from "date-fns";
import { 
  ChevronLeft, 
  ChevronRight, 
  Plus, 
  Search, 
  Calendar as CalendarIcon, 
  Clock, 
  User, 
  Phone,
  MessageSquare,
  Mail,
  ChevronDown,
  RefreshCw,
  LayoutGrid,
  Columns3,
  Rows3,
  List as ListIcon
} from "lucide-react";
import {
  CalendarAppointment,
  CalAppointmentStatus,
  APPOINTMENT_STATUS_COLORS,
  useCalendar
} from "@/contexts/CalendarContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useOrganization } from "@/hooks/useOrganization";
import { useAppointmentTypes } from "@/hooks/useAppointmentTypes";
import { getAppointmentTypeColor } from "@/lib/calendar/appointmentTypes";
import { excludeDialerCallbacks } from "@/lib/calendar/appointmentFilters";
import { appointmentResponsibleUserId, resolveAppointmentAssignee } from "@/lib/calendar/appointmentOwnership";
import AppointmentModal from "@/components/calendar/AppointmentModal";
import FullScreenContactView from "@/components/contacts/FullScreenContactView";
import { Lead } from "@/lib/types";
import { rowToLead } from "@/lib/supabase-contacts";
import { useBranding } from "@/contexts/BrandingContext";
import { PermissionGate } from "@/components/PermissionGate";


// Helper functions from original
function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

const timeStringToDate = (baseDate: Date, time: string) => {
  const date = new Date(baseDate);
  const parts = time.match(/(\d+):(\d+)\s*(AM|PM)/i);
  if (!parts) return date;

  let hours = parseInt(parts[1]);
  const minutes = parseInt(parts[2]);
  const ampm = parts[3].toUpperCase();
  if (ampm === "PM" && hours !== 12) hours += 12;
  if (ampm === "AM" && hours === 12) hours = 0;
  date.setHours(hours, minutes, 0, 0);
  return date;
};

type ViewType = "Month" | "Week" | "Day" | "List";

const VALID_STATUSES: CalAppointmentStatus[] = ["Scheduled", "Confirmed", "Completed", "Cancelled", "No Show"];

type AppointmentSyncMeta = {
  externalEventId: string | null;
  syncSource: string;
  externalProvider: string | null;
};

const CalendarPage: React.FC = () => {
  const { user } = useAuth();
  const { organizationId } = useOrganization();
  const { types: apptTypes } = useAppointmentTypes();
  const {
    appointments,
    loading,
    addAppointment,
    updateAppointment,
    deleteAppointment,
    fetchAppointments
  } = useCalendar();

  // --- Design State ---
  const [appointmentMetaById, setAppointmentMetaById] = useState<Record<string, AppointmentSyncMeta>>({});
  const [currentDate, setCurrentDate] = useState(new Date());
  const { formatDate, formatDateTime, formatTime } = useBranding();

  const [googleConnected, setGoogleConnected] = useState(false);
  // Calendar Pass 3 (B6): Sync Now is only meaningful when two-way sync is enabled,
  // because inbound-sync skips outbound_only integrations server-side. Track the mode
  // so the button can be hidden when it would no-op.
  const [googleSyncMode, setGoogleSyncMode] = useState<"outbound_only" | "two_way">("outbound_only");
  const [syncing, setSyncing] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalEditing, setModalEditing] = useState<CalendarAppointment | null>(null);
  const [modalDefaultDate, setModalDefaultDate] = useState<Date | undefined>(undefined);
  const [modalDefaultTime, setModalDefaultTime] = useState<string | undefined>(undefined);
  const [contactModalLead, setContactModalLead] = useState<Lead | null>(null);

  // Contact search state
  const [contactSearch, setContactSearch] = useState("");
  const [contactResults, setContactResults] = useState<Array<{ id: string; name: string; phone: string; email: string }>>([]);
  const [selectedContact, setSelectedContact] = useState<{ id: string; name: string; phone: string; email: string } | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [creatingNew, setCreatingNew] = useState(false);
  const [newFirstName, setNewFirstName] = useState("");
  const [newLastName, setNewLastName] = useState("");

  // New Design State
  const [searchParams, setSearchParams] = useSearchParams();
  const currentView = (searchParams.get("view") as ViewType) || "Month";
  const setCurrentView = (view: ViewType) => {
    setSearchParams({ view });
  };

  const views: { name: ViewType; icon: any }[] = [
    { name: "Month", icon: LayoutGrid },
    { name: "Week", icon: Columns3 },
    { name: "Day", icon: Rows3 },
    { name: "List", icon: ListIcon },
  ];

  // Logic Implementations
  // Removed local fetchAppointments - now covered by CalendarContext

  const checkGoogleStatus = useCallback(async () => {
    try {
      const { data, error } = await supabase.functions.invoke("google-calendar-status", { body: {} });
      if (!error && data?.connected) {
        setGoogleConnected(true);
        setGoogleSyncMode(data?.syncMode === "two_way" ? "two_way" : "outbound_only");
      } else {
        setGoogleConnected(false);
        setGoogleSyncMode("outbound_only");
      }
    } catch {
      setGoogleConnected(false);
      setGoogleSyncMode("outbound_only");
    }
  }, []);

  const getNavigationLabel = () => {
    if (currentView === "Month") {
      return format(currentDate, "MMMM yyyy");
    }
    if (currentView === "Week") {
      const start = new Date(currentDate);
      start.setDate(start.getDate() - start.getDay());
      const end = new Date(start);
      end.setDate(end.getDate() + 6);
      
      if (start.getMonth() === end.getMonth()) {
        return `${format(start, "MMM d")} – ${format(end, "d, yyyy")}`;
      }
      return `${format(start, "MMM d")} – ${format(end, "MMM d, yyyy")}`;
    }
    if (currentView === "Day") {
      return format(currentDate, "MMM d, yyyy");
    }
    return format(currentDate, "MMMM yyyy");
  };

  useEffect(() => {
    fetchAppointments();
    checkGoogleStatus();
    
    // Handle URL persistence sync
    const contactId = searchParams.get("contact");
    if (contactId) {
      // Small delay to ensure appointments are loaded if needed, 
      // though handleOpenContact might fetch the lead directly.
      setTimeout(() => handleOpenContact(contactId), 500);
    }
  }, [fetchAppointments, checkGoogleStatus, searchParams]);

  const handleSyncNow = async () => {
    setSyncing(true);
    try {
      const { data, error } = await supabase.functions.invoke("google-calendar-inbound-sync", { body: {} });
      if (error) {
        toast({ title: "Sync failed", variant: "destructive" });
      } else {
        toast({ title: "Google Calendar synced", description: `${data?.imported ?? 0} imported, ${data?.updated ?? 0} updated` });
        await fetchAppointments();
      }
    } catch (e) {
      toast({ title: "Sync failed", variant: "destructive" });
    }
    setSyncing(false);
  };

  const syncAppointmentToGoogle = async (payload: any): Promise<{ success: boolean }> => {
    try {
      await supabase.functions.invoke("google-calendar-sync-appointment", {
        body: {
          action: payload.action,
          appointment_id: payload.appointmentId,
          title: payload.title,
          notes: payload.notes,
          start_time: payload.startTime,
          end_time: payload.endTime,
          attendee_email: payload.attendeeEmail,
          external_event_id: payload.externalEventId,
        },
      });
      return { success: true };
    } catch (error) {
      console.error("External sync failed", error);
      return { success: false };
    }
  };

  const resolveAttendeeEmail = async (contactId?: string, fallbackEmail?: string | null) => {
    if (fallbackEmail) return fallbackEmail;
    if (!contactId || !organizationId) return null;
    const { data } = await supabase
      .from("leads")
      .select("email")
      .eq("id", contactId)
      .eq("organization_id", organizationId)
      .maybeSingle();
    return data?.email || null;
  };

  /**
   * Google sync runs detached: the modal closes on the database write alone, so a slow sync can never
   * close (or hold the saving state of) a modal the user has opened in the meantime.
   */
  const syncToGoogleInBackground = (
    run: () => Promise<{ success: boolean }>,
    failure: { title: string; description: string },
  ) => {
    void run()
      .catch(() => ({ success: false }))
      .then((result) => {
        if (!result.success) toast({ ...failure, variant: "destructive" });
      });
  };

  /** Resolves true only once the appointment row was actually written (AppointmentModal awaits it). */
  const handleSave = async (data: Omit<CalendarAppointment, "id">): Promise<boolean> => {
    if (!organizationId || !user?.id) {
      toast({ title: "Cannot save appointment", description: "Missing organization or user context. Please refresh and try again.", variant: "destructive" });
      return false;
    }

    const startDate = timeStringToDate(new Date(data.date), data.startTime);
    const endDate = timeStringToDate(new Date(data.date), data.endTime);
    let contactId = selectedContact?.id || data.contactId || "";
    let attendeeEmail: string | null = selectedContact?.email || null;

    if (!modalEditing && creatingNew && newFirstName.trim() && newLastName.trim()) {
      const { data: newLead, error: leadError } = await supabase
        .from('leads')
        .insert([{
          first_name: newFirstName.trim(),
          last_name: newLastName.trim(),
          organization_id: organizationId,
        }])
        .select().single();
      if (leadError || !newLead) { toast({ title: "Failed to create contact", variant: "destructive" }); return false; }
      contactId = newLead.id;
      attendeeEmail = newLead.email || null;
    }

    // Ownership (AGENT_RULES #22 amendment): user_id = the responsible person picked in the modal;
    // created_by = the scheduler, stamped once by CalendarContext.addAppointment and never rewritten
    // here. organization_id is owned by CalendarContext (insert stamp / update filter).
    const appointmentFields = {
      title: data.title,
      contact_name: data.contactName,
      contact_id: contactId || null,
      type: data.type,
      start_time: startDate.toISOString(),
      end_time: endDate.toISOString(),
      notes: data.notes,
      status: data.status,
      sync_source: "internal",
    };

    if (modalEditing) {
      const existingMeta = appointmentMetaById[modalEditing.id];
      // An edit keeps the current responsible person unless the modal explicitly picked another one.
      const updatePayload = {
        ...appointmentFields,
        user_id: resolveAppointmentAssignee(data.user_id, appointmentResponsibleUserId(modalEditing) ?? user.id),
      };
      try {
        await updateAppointment(modalEditing.id, updatePayload);
        toast({ title: "Appointment updated" });
        setModalOpen(false);
        const appointmentId = modalEditing.id;
        syncToGoogleInBackground(
          async () => syncAppointmentToGoogle({
            action: "update",
            appointmentId,
            title: data.title,
            notes: data.notes,
            startTime: startDate.toISOString(),
            endTime: endDate.toISOString(),
            attendeeEmail: await resolveAttendeeEmail(contactId, attendeeEmail),
            externalEventId: existingMeta?.externalEventId,
          }),
          { title: "Appointment updated", description: "Google Calendar sync failed — changes saved locally only." },
        );
        return true;
      } catch (error) {
        toast({ title: "Failed to update appointment", variant: "destructive" });
        return false;
      }
    }

    const assigneeId = resolveAppointmentAssignee(data.user_id, user.id);
    try {
      const inserted = await addAppointment({ ...appointmentFields, user_id: assigneeId, booking_request_id: data.booking_request_id });
      if (!inserted) { toast({ title: "Failed to save appointment", variant: "destructive" }); return false; }

      setModalOpen(false);

      // Google sync always writes to the CALLER's calendar, and the two-way inbound sync matches rows by
      // user_id = integration owner. Pushing an appointment assigned to someone else would come back as a
      // duplicate owned by the scheduler (and remind them). Only self-assigned appointments are pushed.
      if (assigneeId !== user.id) {
        toast({
          title: "Appointment scheduled",
          ...(googleConnected
            ? { description: `Not added to your Google Calendar — it's assigned to ${data.agent?.trim() || "another user"}.` }
            : {}),
        });
        return true;
      }

      toast({ title: "Appointment scheduled" });
      syncToGoogleInBackground(
        async () => syncAppointmentToGoogle({
          action: "create",
          appointmentId: (inserted as any).id,
          title: data.title,
          notes: data.notes,
          startTime: startDate.toISOString(),
          endTime: endDate.toISOString(),
          attendeeEmail: await resolveAttendeeEmail(contactId, attendeeEmail),
        }),
        { title: "Appointment saved", description: "Google Calendar sync failed — appointment saved locally only." },
      );
      return true;
    } catch (error) {
      console.error("Save error", error);
      toast({ title: "Failed to save appointment", variant: "destructive" });
      return false;
    }
  };

  const handleDeleteAppointment = async (appointmentId: string) => {
    const externalEventId = appointmentMetaById[appointmentId]?.externalEventId;
    try {
      await deleteAppointment(appointmentId);
      toast({ title: "Appointment deleted" });
      setModalOpen(false);
      const syncResult = await syncAppointmentToGoogle({ action: "delete", appointmentId, externalEventId });
      if (!syncResult.success) {
        toast({ title: "Appointment deleted", description: "Google Calendar sync failed — removed locally only.", variant: "destructive" });
      }
    } catch (error) {
      toast({ title: "Failed to delete appointment", variant: "destructive" });
    }
  };


  // Searches leads only — multi-table (clients/recruits) deferred to Pass 2 / Contact Flow.
  const searchContacts = async (query: string) => {
    setContactSearch(query);
    setSelectedContact(null);
    if (query.length < 2) { setContactResults([]); return; }
    if (!organizationId) { setContactResults([]); return; }
    setSearchLoading(true);
    const { data, error } = await supabase
      .from('leads')
      .select('id, first_name, last_name, phone, email')
      .eq('organization_id', organizationId)
      .or(`first_name.ilike.%${query}%,last_name.ilike.%${query}%`)
      .limit(8);
    if (!error && data) {
      setContactResults(data.map(l => ({ id: l.id, name: `${l.first_name} ${l.last_name}`, phone: l.phone || "", email: l.email || "" })));
    }
    setSearchLoading(false);
  };

  const openSchedule = (date?: Date, time?: string) => {
    setModalEditing(null);
    setModalDefaultDate(date || currentDate);
    setModalDefaultTime(time);
    setModalOpen(true);
  };


  const openEdit = (a: CalendarAppointment) => {
    const meta = appointmentMetaById[a.id];
    if (meta?.syncSource === "external") {
      toast({ title: "Managed in Google Calendar", description: "Edit it in Google Calendar to update it here." });
      return;
    }
    setModalEditing(a);
    setModalOpen(true);
  };

  const handleOpenContact = async (contactId: string) => {
    if (!contactId || !organizationId) return;
    const { data, error } = await supabase
      .from('leads')
      .select('*')
      .eq('id', contactId)
      .eq('organization_id', organizationId)
      .maybeSingle();

    if (!error && data) {
      // Marshal the RAW row through the canonical mapper. The previous
      // `data as unknown as Lead` cast was not true: FullScreenContactView reads camelCase,
      // so a raw snake_case row made its Call button dispatch "undefined undefined".
      setContactModalLead(rowToLead(data));
    } else {
      toast({ title: "Failed to fetch contact details", variant: "destructive" });
    }
  };


  // Helper View Renders
  const renderMonthView = () => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = Math.max(35, Math.ceil((firstDay + daysInMonth) / 7) * 7);

    return (
      <div className="grid grid-cols-7 auto-rows-[minmax(4rem,1fr)] grid-rows-[auto] gap-px bg-border/50 border border-border rounded-xl overflow-y-auto shadow-sm h-full flex-1">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
          <div key={day} className="sticky top-0 z-20 bg-muted py-1 text-center text-[10px] font-semibold text-muted-foreground uppercase tracking-wider shrink-0">
            {day}
          </div>
        ))}
        {Array.from({ length: cells }).map((_, i) => {
          const date = new Date(year, month, i - firstDay + 1);
          const isCurrentMonth = date.getMonth() === month;
          const dayAppts = appointments.filter(a => sameDay(new Date(a.date), date));

          return (
            <div key={i} onClick={() => setCurrentDate(date)} className={`h-full min-w-0 overflow-y-auto bg-card p-1.5 border-t border-border transition-colors hover:bg-accent/5 cursor-pointer relative ${!isCurrentMonth ? "opacity-30" : ""} ${sameDay(date, currentDate) ? "ring-2 ring-primary ring-inset z-10" : ""}`}>

              <button type="button" aria-label={format(date, "MMMM d, yyyy")} aria-pressed={sameDay(date, currentDate)}
                className={`block min-h-6 min-w-6 text-left text-xs font-medium focus-visible:ring-2 focus-visible:ring-ring ${isCurrentMonth && sameDay(date, new Date()) ? "bg-primary text-primary-foreground w-6 h-6 flex items-center justify-center rounded-full" : "text-foreground"}`}>
                {date.getDate()}
              </button>
              <div className="mt-1 space-y-0.5 overflow-hidden">
                {dayAppts.slice(0, 3).map(a => {
                  const c = getAppointmentTypeColor(a.type, apptTypes);
                  return (
                    <div key={a.id} onClick={(e) => { e.stopPropagation(); openEdit(a); }} className="text-[9px] px-1 py-0 rounded border truncate font-medium" style={{ backgroundColor: `${c}15`, color: c, borderColor: `${c}40` }}>
                      {a.startTime.split(':')[0]} {a.title}
                    </div>
                  );
                })}
                {dayAppts.length > 3 && <div className="text-[8px] text-muted-foreground pl-1">+{dayAppts.length - 3} more</div>}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderWeekView = () => (
    <div className="bg-card border border-border rounded-xl overflow-hidden shadow-sm flex flex-col h-full bg-muted/5">
       <div className="grid grid-cols-8 gap-px bg-border/50 border-b border-border shrink-0">
        <div className="bg-muted/10 p-2"></div>
        {Array.from({ length: 7 }).map((_, i) => {
          const d = new Date(currentDate);
          d.setDate(d.getDate() - d.getDay() + i);
          return (
            <div key={i} className="bg-muted/10 p-2 text-center">
              <div className="text-[10px] font-semibold text-muted-foreground uppercase">{format(d, 'EEE')}</div>
              <div className={`text-sm font-bold ${sameDay(d, new Date()) ? "text-primary" : ""}`}>{d.getDate()}</div>
            </div>
          );
        })}
      </div>
      <div className="flex-1 overflow-y-auto no-scrollbar">
        <div className="grid grid-cols-8 gap-px bg-border/10">
          <div className="col-span-1 border-r border-border bg-card/50">
            {Array.from({ length: 14 }).map((_, i) => (
              <div key={i} className="h-20 border-b border-border/50 text-[9px] text-muted-foreground px-0.5 sm:px-1.5 py-1.5 text-right">{(i + 7) % 12 || 12}:00 {i + 7 >= 12 ? "PM" : "AM"}</div>
            ))}
          </div>
          {Array.from({ length: 7 }).map((_, i) => {
             const d = new Date(currentDate);
             d.setDate(d.getDate() - d.getDay() + i);
             const dayAppts = appointments.filter(a => sameDay(new Date(a.date), d));
             return (
              <div key={i} className="relative group border-r border-border last:border-r-0">
                 {Array.from({ length: 14 }).map((_, j) => (
                  <div key={j} className="h-20 border-b border-border/50 group-hover:bg-accent/5 transition-colors"></div>
                ))}
                {dayAppts.map(a => {
                  const [hourStr, minPart] = a.startTime.split(':');
                  const hour = parseInt(hourStr) + (a.startTime.includes('PM') && hourStr !== '12' ? 12 : (a.startTime.includes('AM') && hourStr === '12' ? -12 : 0));
                  const top = (hour - 7) * 80 + (parseInt(minPart) / 60) * 80;
                  const c = getAppointmentTypeColor(a.type, apptTypes);
                  return (
                    <div key={a.id} onClick={() => openEdit(a)} className="absolute left-0.5 right-0.5 p-1.5 rounded-md border-l-2 shadow-sm z-10 cursor-pointer hover:brightness-95 transition-all text-xs overflow-hidden" style={{ top: `${top}px`, backgroundColor: `${c}20`, borderColor: c }}>
                      <div className="font-bold truncate" style={{ color: c }}>{a.title}</div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  const renderDayView = () => {
    const dayAppts = appointments.filter(a => sameDay(new Date(a.date), currentDate));
    return (
      <div className="bg-card border border-border rounded-xl overflow-hidden shadow-sm flex flex-col h-full">
        <div className="p-4 border-b border-border flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-base font-bold">{format(currentDate, 'EEEE')}</h3>
            <p className="text-xs text-muted-foreground">{formatDate(currentDate)}</p>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto no-scrollbar p-6">
          <div className="space-y-6">
            {dayAppts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
                <CalendarIcon className="w-12 h-12 mb-4 opacity-20" />
                <p>No appointments</p>
              </div>
            ) : (
              dayAppts.map(appt => (
                <div key={appt.id} onClick={() => openEdit(appt)} className="flex gap-6 items-start group cursor-pointer">
                  <div className="w-20 pt-1 text-sm font-medium text-muted-foreground shrink-0">{appt.startTime}</div>
                  <div className="flex-1 p-5 rounded-xl border border-border hover:border-primary/50 hover:shadow-md transition-all bg-accent/5" style={{ borderLeft: `4px solid ${getAppointmentTypeColor(appt.type, apptTypes)}` }}>
                    <div className="flex justify-between items-start">
                      <div>
                        <h4 className="text-base font-bold text-foreground">{appt.title}</h4>
                        <div className="flex items-center gap-4 mt-2">
                           <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                             <User className="w-3.5 h-3.5" /> {appt.contactName}
                           </div>
                           <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                             <Clock className="w-3.5 h-3.5" /> {appt.endTime ? `${appt.startTime} - ${appt.endTime}` : appt.startTime}
                           </div>
                        </div>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-bold uppercase" style={{ backgroundColor: `${APPOINTMENT_STATUS_COLORS[appt.status]}20`, color: APPOINTMENT_STATUS_COLORS[appt.status] }}>
                        {appt.status}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderListView = () => (
    <div className="bg-card border border-border rounded-xl overflow-hidden shadow-sm h-full flex flex-col">
      <div className="overflow-y-auto no-scrollbar">
        <table className="w-full text-left">
          <thead className="sticky top-0 z-10 bg-muted/20 border-b border-border">
            <tr className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
              <th className="px-6 py-4">Title</th>
              <th className="px-6 py-4">Contact</th>
              <th className="px-6 py-4">Date & Time</th>
              <th className="px-6 py-4">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {listAppointments.map(appt => (
              <tr key={appt.id} onClick={() => openEdit(appt)} className="hover:bg-accent/5 transition-colors cursor-pointer group">
                <td className="px-6 py-4">
                  <div className="flex items-center gap-3">
                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: getAppointmentTypeColor(appt.type, apptTypes) }} />
                    <span className="text-sm font-medium text-foreground">{appt.title}</span>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary text-[10px] font-bold">
                      {(appt.contactName || "?")[0]}
                    </div>
                    <span className="text-sm truncate">{appt.contactName}</span>
                  </div>
                </td>
                 <td className="px-6 py-4">
                    <div className="text-sm text-foreground">{formatDate(new Date(appt.date))}</div>
                    <div className="text-[10px] text-muted-foreground">{appt.startTime}</div>
                 </td>
                <td className="px-6 py-4">
                  <span className="px-2 py-1 rounded-full text-[10px] font-bold uppercase" style={{ backgroundColor: `${APPOINTMENT_STATUS_COLORS[appt.status]}20`, color: APPOINTMENT_STATUS_COLORS[appt.status] }}>{appt.status}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  // List tab only: dialer-generated callback records stay visible in
  // Month/Week/Day/Agenda but are excluded from the List table.
  const listAppointments = useMemo(() => excludeDialerCallbacks(appointments), [appointments]);

  const agendaAppts = useMemo(() => {
    return appointments
      .filter(a => sameDay(new Date(a.date), currentDate))
      .sort((a,b) => {
        const timeA = timeStringToDate(new Date(a.date), a.startTime).getTime();
        const timeB = timeStringToDate(new Date(b.date), b.startTime).getTime();
        return timeA - timeB;
      });
  }, [appointments, currentDate]);

  if (loading) return (

    <div className="h-full flex items-center justify-center">
      <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  );

  const shouldShowContactSearch = modalOpen && !modalEditing && !selectedContact && !creatingNew;
  const shouldShowCreateForm = modalOpen && !modalEditing && creatingNew && !selectedContact;
  const shouldShowAppointmentModal = modalOpen && (!!modalEditing || !!selectedContact || (creatingNew && !!newFirstName && !!newLastName));

  return (
    <div className="p-4 space-y-4 max-w-[1600px] mx-auto h-[calc(100vh-var(--topbar-height)-1rem)] flex flex-col overflow-hidden animate-in fade-in duration-500">
      {/* Consolidated Header */}
      <div className="relative flex flex-wrap gap-2 items-center justify-between bg-card p-3 rounded-xl border border-border shadow-sm shrink-0 min-h-[64px]">
        <div className="flex items-center bg-muted/50 p-1 rounded-lg border border-border backdrop-blur-sm z-10">
          {views.map(v => (
            <button key={v.name} aria-label={v.name} aria-pressed={v.name === currentView} onClick={() => setCurrentView(v.name)} className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-all duration-200 ${currentView === v.name ? "bg-card text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground hover:bg-accent/50"}`}>
              <v.icon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{v.name}</span>
            </button>
          ))}
        </div>



        <div className="flex flex-wrap items-center gap-2 sm:gap-3 z-10">
          <div className="hidden lg:flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-accent/30 border border-border mr-2">
            <Search className="w-3.5 h-3.5 text-muted-foreground" />
            <input 
              type="text" 
              placeholder="Search leads..."
              className="bg-transparent border-none text-xs focus:ring-0 w-32" 
              value={contactSearch}
              onChange={(e) => setContactSearch(e.target.value)}
            />
          </div>
          {googleConnected && googleSyncMode === "two_way" && (
            <button
              aria-label="Sync Google Calendar"
              onClick={handleSyncNow}
              disabled={syncing}
              title="Import new Google Calendar events into AgentFlow"
              className="p-2 rounded-lg bg-accent/50 border border-border text-muted-foreground hover:text-foreground transition-all disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
            </button>
          )}
          <div className="flex items-center gap-1 bg-muted/30 p-0.5 rounded-lg border border-border">
            <button
              aria-label={`Previous ${currentView === "List" ? "month" : currentView.toLowerCase()}`}
              onClick={() => {
                if (currentView === "Month") setCurrentDate(subMonths(currentDate, 1));
                else if (currentView === "Week") setCurrentDate(subWeeks(currentDate, 1));
                else if (currentView === "Day") setCurrentDate(subDays(currentDate, 1));
                else setCurrentDate(subMonths(currentDate, 1));
              }} 
              className="p-1.5 rounded-md hover:bg-accent transition-colors"
            >
              <ChevronLeft className="w-4 h-4"/>
            </button>
            <span className="px-3 text-[11px] font-bold text-foreground uppercase tracking-tight min-w-[120px] text-center border-x border-border/50">
              {getNavigationLabel()}
            </span>
            <button
              aria-label={`Next ${currentView === "List" ? "month" : currentView.toLowerCase()}`}
              onClick={() => {
                if (currentView === "Month") setCurrentDate(addMonths(currentDate, 1));
                else if (currentView === "Week") setCurrentDate(addWeeks(currentDate, 1));
                else if (currentView === "Day") setCurrentDate(addDays(currentDate, 1));
                else setCurrentDate(addMonths(currentDate, 1));
              }} 
              className="p-1.5 rounded-md hover:bg-accent transition-colors"
            >
              <ChevronRight className="w-4 h-4"/>
            </button>
          </div>
          <PermissionGate feature="Create Appointments">
            <button aria-label="Schedule" onClick={() => openSchedule()} className="flex items-center gap-1.5 px-4 py-2.5 bg-primary text-primary-foreground rounded-lg font-bold text-xs shadow-lg shadow-primary/20 hover:scale-[1.02] active:scale-[0.98] transition-all">
              <Plus className="w-3.5 h-3.5" /> <span className="hidden md:inline">Schedule</span>
            </button>
          </PermissionGate>
        </div>
      </div>

      <div className="flex-1 flex flex-row gap-4 min-h-0 overflow-hidden">
        <div className="flex-1 min-w-0 relative min-h-0">
          {currentView === "Month" && renderMonthView()}
          {currentView === "Week" && renderWeekView()}
          {currentView === "Day" && renderDayView()}
          {currentView === "List" && renderListView()}
        </div>

        <div className="w-80 hidden xl:flex flex-col bg-card border border-border rounded-xl shadow-sm overflow-hidden min-h-0">
          <div className="p-4 border-b border-border bg-muted/10 shrink-0">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2 uppercase tracking-tight">
              <Rows3 className="w-4 h-4 text-primary" />
              Agenda
            </h3>
          </div>
          <div className="flex-1 overflow-y-auto no-scrollbar p-3 space-y-3">
             <div className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest px-1">
              {sameDay(currentDate, new Date()) ? "Today" : format(currentDate, 'MMM d')}
            </div>
            {agendaAppts.length === 0 ? (
               <div className="flex flex-col items-center justify-center py-10 text-center px-4 bg-muted/5 rounded-xl border border-dashed border-border">
                  <Clock className="w-8 h-8 text-muted-foreground mb-2 opacity-20" />
                  <p className="text-[10px] text-muted-foreground">No events scheduled</p>
                  <button onClick={() => openSchedule(currentDate)} className="mt-3 text-[10px] font-bold text-primary hover:underline uppercase tracking-tight">Schedule One</button>
               </div>
            ) : (
              agendaAppts.map(appt => (

                <div key={appt.id} onClick={() => openEdit(appt)} className="group relative bg-accent/10 border border-border rounded-xl p-3 hover:border-primary/40 hover:shadow-md transition-all cursor-pointer">
                  <div className="flex items-center justify-between mb-2">
                    {(() => {
                      const c = getAppointmentTypeColor(appt.type, apptTypes);
                      return (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase" style={{ backgroundColor: `${c}20`, color: c }}>
                          {appt.type}
                        </span>
                      );
                    })()}
                    <div className="flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity" onClick={e => e.stopPropagation()}>
                      <button className="p-1 rounded bg-background border border-border text-muted-foreground hover:text-primary"><Phone className="w-3 h-3"/></button>
                      <button className="p-1 rounded bg-background border border-border text-muted-foreground hover:text-success"><MessageSquare className="w-3 h-3"/></button>
                    </div>
                  </div>
                  <h4 className="text-sm font-bold text-foreground mb-1 group-hover:text-primary transition-colors">{appt.title}</h4>
                  <div className="space-y-1">
                     <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                      <Clock className="w-3 h-3" />
                      <span>{formatDate(new Date(appt.date))} at {appt.startTime}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                      <User className="w-3 h-3" />
                      <span className="font-medium text-foreground">{appt.contactName}</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <AppointmentModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
        onDelete={modalEditing ? handleDeleteAppointment : undefined}
        editing={modalEditing}
        defaultDate={modalDefaultDate}
        defaultTime={modalDefaultTime}
        prefillContactName={selectedContact?.name}
        prefillContactId={selectedContact?.id}
      />


      {contactModalLead && (
        <FullScreenContactView
          key={contactModalLead.id}
          contact={contactModalLead}
          type="lead"
          onClose={() => setContactModalLead(null)}
          onUpdate={async (id, data) => {
            await supabase.from("leads").update(data).eq("id", id);
            fetchAppointments();
          }}
          onDelete={async (id) => {
            await supabase.from("leads").delete().eq("id", id);
            setContactModalLead(null);
            fetchAppointments();
          }}
        />
      )}
    </div>
  );
};

export default CalendarPage;
