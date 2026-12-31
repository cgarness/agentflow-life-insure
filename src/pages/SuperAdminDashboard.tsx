import React, { useState, useEffect, useCallback } from "react";
import { z } from "zod";
import { useNavigate } from "react-router-dom";
import {
  Building2, Users, PhoneCall, DollarSign, Plus, Search,
  MoreHorizontal, ExternalLink, Loader2, CheckCircle2,
  ShieldCheck, Activity,
} from "lucide-react";
import SystemMonitoringTab from "@/components/super-admin/system/SystemMonitoringTab";
import TwilioBalanceTile from "@/components/super-admin/TwilioBalanceTile";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import AgencyProvisioningWizard from "@/components/super-admin/provisioning/AgencyProvisioningWizard";
import ProvisioningPanel from "@/components/super-admin/provisioning/ProvisioningPanel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Mail, RefreshCw } from "lucide-react";
import ProvisioningStatusBadge from "@/components/super-admin/provisioning/ProvisioningStatusBadge";

// ---- Types ----
interface Organization {
  id: string;
  name: string;
  slug: string | null;
  logo_url: string | null;
  created_at: string;
  /** Company Branding (`company_settings.company_name`); falls back to `organizations.name`. */
  displayName: string;
  userCount?: number;
  leadCount?: number;
  status?: "active" | "suspended" | "archived";
  twilio_subaccount_sid?: string | null;
  twilio_subaccount_status?: string | null;
  twilio_provisioned_at?: string | null;
}

/** From RPC `super_admin_dashboard_snapshot`. */
const dashboardSnapshot = z.object({
  organizations: z.array(z.object({
    id: z.string(),
    name: z.string(),
    slug: z.string().nullable(),
    logo_url: z.string().nullable(),
    created_at: z.string().nullable(),
    status: z.enum(["active", "suspended", "archived"]),
    display_name: z.string(),
    user_count: z.number(),
    lead_count: z.number(),
    twilio_subaccount_sid: z.string().nullable(),
    twilio_subaccount_status: z.string().nullable(),
    twilio_provisioned_at: z.string().nullable(),
  })),
  total_users: z.number(),
  total_leads: z.number(),
  active_calls: z.number(),
});

const superAdminUser = z.object({
  id: z.string(),
  first_name: z.string().nullable(),
  last_name: z.string().nullable(),
  email: z.string(),
  role: z.string(),
  status: z.string(),
  organization_id: z.string().nullable(),
  organization_name: z.string().nullable(),
  agency_display_name: z.string(),
  created_at: z.string(),
});
type SuperAdminUser = z.infer<typeof superAdminUser>;

const ORG_STATUS_OPTIONS = ["All", "Active", "Suspended", "Archived"] as const;
type OrgStatusFilter = typeof ORG_STATUS_OPTIONS[number];

// ---- Health Tile ----
const HealthTile: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: string | number;
  subtitle?: string;
  color: string;
}> = ({ icon, label, value, subtitle, color }) => (
  <Card className="relative overflow-hidden border-border/50 bg-card/80 backdrop-blur-sm">
    <CardContent className="p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-muted-foreground font-medium">{label}</p>
          <p className="text-3xl font-bold mt-1 tracking-tight">{value}</p>
          {subtitle && <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>}
        </div>
        <div className={`p-3 rounded-xl ${color}`}>{icon}</div>
      </div>
    </CardContent>
    <div className={`absolute bottom-0 left-0 right-0 h-1 ${color.replace('bg-', 'bg-')}`} />
  </Card>
);

// ---- Main Dashboard ----
const SuperAdminDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { profile, realProfile, isImpersonating, automationSessionRevision, isRealProfilePending } = useAuth();
  const operator = !isImpersonating && !isRealProfilePending && realProfile?.status === "Active" && realProfile.is_super_admin ? realProfile.id : null;
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<OrgStatusFilter>("All");
  const [wizardOpen, setWizardOpen] = useState(false);
  useEffect(() => { if (!operator || automationSessionRevision == null) setWizardOpen(false); }, [operator, automationSessionRevision]);
  const [totalUsers, setTotalUsers] = useState(0);
  const [totalLeads, setTotalLeads] = useState(0);
  const [activeCalls, setActiveCalls] = useState(0);

  // Users state
  const [allUsers, setAllUsers] = useState<SuperAdminUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userSearch, setUserSearch] = useState("");

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      // Cross-tenant aggregates + per-agency counts: SECURITY DEFINER RPC (super admin JWT only).
      // Day-to-day RLS scopes tenant data to JWT organization_id — direct table selects no longer suffice here.
      const { data: rawSnap, error: snapErr } = await supabase.rpc("super_admin_dashboard_snapshot");
      if (snapErr) throw snapErr;

      const result = dashboardSnapshot.safeParse(rawSnap);
      if (!result.success) {
        setOrgs([]);
        setTotalUsers(0);
        setTotalLeads(0);
        setActiveCalls(0);
        return;
      }

      const snap = result.data;
      const enriched = snap.organizations.map((row): Organization => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        logo_url: row.logo_url,
        created_at: row.created_at ?? "",
        status: row.status,
        displayName: row.display_name?.trim() || row.name || "Agency",
        userCount: row.user_count ?? 0,
        leadCount: row.lead_count ?? 0,
        twilio_subaccount_sid: row.twilio_subaccount_sid,
        twilio_subaccount_status: row.twilio_subaccount_status,
        twilio_provisioned_at: row.twilio_provisioned_at,
      }));

      setOrgs(enriched);
      setTotalUsers(snap.total_users ?? 0);
      setTotalLeads(snap.total_leads ?? 0);
      setActiveCalls(snap.active_calls ?? 0);
    } catch (e: any) {
      toast({ title: "Failed to load data", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const fetchUsers = useCallback(async () => {
    setLoadingUsers(true);
    try {
      const { data, error } = await supabase.rpc("super_admin_all_users");
      if (error) throw error;
      setAllUsers(superAdminUser.array().parse(data ?? []));
    } catch (e: any) {
      toast({ title: "Failed to load users", description: e.message, variant: "destructive" });
    } finally {
      setLoadingUsers(false);
    }
  }, [toast]);

  const handleUpdateUser = async (userId: string, role?: string, status?: string) => {
    try {
      const { error } = await supabase.rpc("super_admin_update_user", {
        p_user_id: userId,
        p_role: role,
        p_status: status,
      });
      if (error) throw error;
      toast({ title: "User updated successfully" });
      fetchUsers(); // Refresh list
    } catch (e: any) {
      toast({ title: "Failed to update user", description: e.message, variant: "destructive" });
    }
  };

  const handleRetryProvisioning = async (orgId: string) => {
    try {
      const { data, error } = await supabase.functions.invoke<Record<string, unknown>>(
        "retry-twilio-provisioning",
        { body: { organization_id: orgId } },
      );
      if (error) throw error;
      
      const status = String((data as { status?: string } | null)?.status ?? "");
      toast({
        title: status === "active" ? "Provisioned" : status === "already_provisioned" ? "Already provisioned" : "Retry submitted",
        description: status === "active" 
          ? "Twilio subaccount created successfully." 
          : `Status: ${status || "unknown"}`,
      });
      fetchData(); // Refresh to show new status
    } catch (e: any) {
      toast({ title: "Retry failed", description: e.message, variant: "destructive" });
    }
  };

  useEffect(() => {
    fetchData();
    fetchUsers();
  }, [fetchData, fetchUsers]);

  const handleVerifyBadge = async () => {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (error) throw error;
      if (!session) {
        toast({ title: "No active session", variant: "destructive" });
        return;
      }

      // Decode JWT Payload (root claims)
      const token = session.access_token;
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(atob(base64).split('').map(function(c) {
        return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
      }).join(''));
      
      const payload = JSON.parse(jsonPayload);

      console.log("🔒 Security Badge Verified:", payload);

      toast({
        title: "Security Badge Verified",
        description: (
          <div className="mt-2 space-y-1.5 font-mono text-[10px]">
            <div className="flex justify-between border-b pb-1">
              <span>ORG_ID:</span>
              <span className="text-blue-500">{payload.org_id || "MISSING"}</span>
            </div>
            <div className="flex justify-between border-b pb-1">
              <span>ROLE:</span>
              <span className="text-emerald-500 font-bold">{payload.user_role || "MISSING"}</span>
            </div>
            <div className="flex justify-between">
              <span>SUPER_ADMIN:</span>
              <span className={payload.is_super_admin ? "text-amber-500 font-bold" : "text-red-500"}>
                {payload.is_super_admin ? "YES (Security Pass)" : "NO"}
              </span>
            </div>
          </div>
        ) as any,
        duration: 10000,
      });
    } catch (e: any) {
      toast({ title: "Verification Failed", description: e.message, variant: "destructive" });
    }
  };

  const filtered = orgs.filter((o) =>
    (o.displayName || o.name).toLowerCase().includes(search.toLowerCase()) &&
    (statusFilter === "All" || (o.status || "active") === statusFilter.toLowerCase())
  );

  const filteredUsers = allUsers.filter((u) =>
    (u.first_name || "").toLowerCase().includes(userSearch.toLowerCase()) ||
    (u.last_name || "").toLowerCase().includes(userSearch.toLowerCase()) ||
    u.email.toLowerCase().includes(userSearch.toLowerCase()) ||
    u.organization_name?.toLowerCase().includes(userSearch.toLowerCase()) ||
    u.agency_display_name.toLowerCase().includes(userSearch.toLowerCase())
  );
  
  const handleViewDetail = (id: string) => {
    navigate(`/super-admin/organizations/${id}`);
  };

  return (
    <div className="space-y-6 p-1">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Agencies</h1>
        </div>
        <div className="flex gap-2">
          {realProfile?.platform_role === "platform_admin" && (
            <Button
              variant="outline"
              onClick={() => navigate("/control-center")}
              className="gap-2 border-indigo-500/50 text-indigo-600 hover:bg-indigo-500/5 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
            >
              <Activity className="w-4 h-4" />
              Control Center
            </Button>
          )}
          <Button 
            variant="outline" 
            onClick={handleVerifyBadge} 
            className="gap-2 border-amber-500/50 text-amber-600 hover:bg-amber-500/5 hover:text-amber-700"
          >
            <ShieldCheck className="w-4 h-4" />
            Verify Security Badge
          </Button>
          <Button id="new-agency-trigger" disabled={!operator || automationSessionRevision == null} onClick={() => setWizardOpen(true)} className="gap-2">
            <Plus className="w-4 h-4" />
            New Agency
          </Button>
        </div>
      </div>

      {/* Health Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <HealthTile
          icon={<Building2 className="w-5 h-5 text-white" />}
          label="Total Agencies"
          value={orgs.length}
          color="bg-blue-600"
        />
        <HealthTile
          icon={<Users className="w-5 h-5 text-white" />}
          label="Total Users"
          value={totalUsers}
          color="bg-violet-600"
        />
        <HealthTile
          icon={<PhoneCall className="w-5 h-5 text-white" />}
          label="Active Call Legs"
          value={activeCalls}
          subtitle="In-progress calls"
          color="bg-emerald-600"
        />
        <HealthTile
          icon={<DollarSign className="w-5 h-5 text-white" />}
          label="Total Leads"
          value={totalLeads.toLocaleString()}
          color="bg-amber-600"
        />
        <TwilioBalanceTile />
      </div>

      {/* Main Content Tabs */}
      <Tabs defaultValue="agencies" className="space-y-6">
        <TabsList className="bg-muted/50 p-1">
          <TabsTrigger value="agencies" className="gap-2">
            <Building2 className="w-4 h-4" />
            Agencies
          </TabsTrigger>
          <TabsTrigger value="users" className="gap-2">
            <Users className="w-4 h-4" />
            Users
          </TabsTrigger>
          <TabsTrigger value="system" className="gap-2">
            <Activity className="w-4 h-4" />
            System Monitoring
          </TabsTrigger>
        </TabsList>

        <TabsContent value="agencies" className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg">Platform Agencies</CardTitle>
                <div className="relative w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="Search agencies…"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-9 h-9"
                  />
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2 flex-wrap">
                {ORG_STATUS_OPTIONS.map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                      statusFilter === status
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background text-muted-foreground border-border hover:bg-muted/70"
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {loading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b bg-muted/30">
                        <th className="text-left font-medium text-muted-foreground px-6 py-3">Agency</th>
                        <th className="text-center font-medium text-muted-foreground px-4 py-3">Users</th>
                        <th className="text-center font-medium text-muted-foreground px-4 py-3">Leads</th>
                        <th className="text-left font-medium text-muted-foreground px-4 py-3">Twilio Status</th>
                        <th className="text-left font-medium text-muted-foreground px-4 py-3">Org Status</th>
                        <th className="text-left font-medium text-muted-foreground px-4 py-3">Created</th>
                        <th className="text-right font-medium text-muted-foreground px-6 py-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((org) => (
                        <tr 
                          key={org.id} 
                          className="border-b last:border-b-0 hover:bg-muted/20 transition-colors cursor-pointer group"
                        >
                          <td className="px-6 py-4 font-medium group-hover:text-primary transition-colors" onClick={() => handleViewDetail(org.id)}>
                            {org.displayName}
                          </td>
                          <td className="px-4 py-4 text-center" onClick={() => handleViewDetail(org.id)}>{org.userCount}</td>
                          <td className="px-4 py-4 text-center" onClick={() => handleViewDetail(org.id)}>{org.leadCount}</td>
                          <td className="px-4 py-4" onClick={() => handleViewDetail(org.id)}>
                            <div className="flex flex-col gap-1">
                              <ProvisioningStatusBadge status={org.twilio_subaccount_status} />
                              {org.twilio_subaccount_sid && (
                                <span className="text-[10px] font-mono text-muted-foreground opacity-70">
                                  {org.twilio_subaccount_sid.substring(0, 8)}...
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-4" onClick={() => handleViewDetail(org.id)}>
                            <Badge variant="outline" className="capitalize">
                              {org.status || "active"}
                            </Badge>
                          </td>
                          <td className="px-4 py-4 text-muted-foreground" onClick={() => handleViewDetail(org.id)}>
                            {org.created_at ? new Date(org.created_at).toLocaleDateString() : "—"}
                          </td>
                          <td className="px-6 py-4 text-right">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                                  <MoreHorizontal className="w-4 h-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem 
                                  className="gap-2 cursor-pointer"
                                  onClick={() => handleViewDetail(org.id)}
                                >
                                  <ExternalLink className="w-4 h-4" />
                                  View Details
                                </DropdownMenuItem>
                                <DropdownMenuItem 
                                  className="gap-2 cursor-pointer"
                                  onClick={() => handleViewDetail(org.id)}
                                >
                                  <Users className="w-4 h-4" />
                                  Manage Users
                                </DropdownMenuItem>
                                {(org.twilio_subaccount_status === 'pending' || org.twilio_subaccount_status === 'pending_manual') && !org.twilio_subaccount_sid && (
                                  <DropdownMenuItem 
                                    className="gap-2 cursor-pointer text-amber-600 focus:text-amber-700"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleRetryProvisioning(org.id);
                                    }}
                                  >
                                    <RefreshCw className="w-4 h-4" />
                                    Retry Twilio Provisioning
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </td>
                        </tr>
                      ))}
                      {filtered.length === 0 && (
                        <tr>
                          <td colSpan={6} className="text-center py-8 text-muted-foreground">
                            {search ? "No agencies match your search." : "No agencies yet."}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="users" className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg">Platform Users</CardTitle>
                <div className="relative w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="Search users…"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    className="pl-9 h-9"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {loadingUsers ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-muted/30">
                        <th className="text-left font-medium text-muted-foreground px-6 py-3">User</th>
                        <th className="text-left font-medium text-muted-foreground px-4 py-3">Agency</th>
                        <th className="text-left font-medium text-muted-foreground px-4 py-3">Role</th>
                        <th className="text-left font-medium text-muted-foreground px-4 py-3">Status</th>
                        <th className="text-left font-medium text-muted-foreground px-4 py-3">Joined</th>
                        <th className="text-right font-medium text-muted-foreground px-6 py-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredUsers.map((user) => (
                        <tr key={user.id} className="border-b last:border-b-0 hover:bg-muted/10 transition-colors group">
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs">
                                {(user.first_name?.[0] || user.email[0]).toUpperCase()}
                              </div>
                              <div className="flex flex-col">
                                <span className="font-semibold text-foreground">
                                  {user.first_name} {user.last_name}
                                </span>
                                <span className="text-xs text-muted-foreground flex items-center gap-1">
                                  <Mail className="w-3 h-3" />
                                  {user.email}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-4">
                            <div 
                              className="text-primary hover:underline cursor-pointer font-medium"
                              onClick={() => handleViewDetail(user.organization_id)}
                            >
                              {user.agency_display_name || user.organization_name}
                            </div>
                          </td>
                          <td className="px-4 py-4">
                            <Badge variant="outline" className={`
                              ${user.role === 'Admin' ? 'border-amber-500/50 text-amber-600 bg-amber-500/5' : 'border-blue-500/50 text-blue-600 bg-blue-500/5'}
                              font-medium text-[10px] uppercase tracking-wide
                            `}>
                              {user.role}
                            </Badge>
                          </td>
                          <td className="px-4 py-4">
                            <div className="flex items-center gap-2">
                              <div className={`w-1.5 h-1.5 rounded-full ${user.status === 'Active' ? 'bg-green-500' : 'bg-red-400'}`} />
                              <span className="text-xs">{user.status}</span>
                            </div>
                          </td>
                          <td className="px-4 py-4 text-muted-foreground text-xs">
                            {new Date(user.created_at).toLocaleDateString()}
                          </td>
                          <td className="px-6 py-4 text-right">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                                  <MoreHorizontal className="w-4 h-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-48">
                                <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground border-b mb-1">
                                  Manage Role
                                </div>
                                {["Admin", "Team Leader", "Agent"].map((role) => (
                                  <DropdownMenuItem 
                                    key={role}
                                    className="cursor-pointer"
                                    onClick={() => handleUpdateUser(user.id, role)}
                                  >
                                    <ShieldCheck className={`w-4 h-4 mr-2 ${user.role === role ? "text-primary" : "opacity-0"}`} />
                                    {role}
                                  </DropdownMenuItem>
                                ))}
                                
                                <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground border-b my-1">
                                  Manage Status
                                </div>
                                {["Active", "Inactive"].map((status) => (
                                  <DropdownMenuItem 
                                    key={status}
                                    className="cursor-pointer"
                                    onClick={() => handleUpdateUser(user.id, undefined, status)}
                                  >
                                    <CheckCircle2 className={`w-4 h-4 mr-2 ${user.status === status ? "text-green-500" : "opacity-0"}`} />
                                    {status}
                                  </DropdownMenuItem>
                                ))}

                                <div className="border-t my-1" />
                                <DropdownMenuItem 
                                  className="gap-2 cursor-pointer"
                                  onClick={() => handleViewDetail(user.organization_id)}
                                >
                                  <ExternalLink className="w-4 h-4" />
                                  View Agency Details
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </td>
                        </tr>
                      ))}
                      {filteredUsers.length === 0 && (
                        <tr>
                          <td colSpan={6} className="text-center py-12 text-muted-foreground">
                            {userSearch ? "No users match your criteria." : "No users found across any agency."}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="system" className="space-y-6">
          <SystemMonitoringTab />
        </TabsContent>
      </Tabs>
 
      {/* Provisioning Wizard */}
      {wizardOpen && operator && automationSessionRevision != null && (
        <AgencyProvisioningWizard key={operator + ":" + automationSessionRevision} operator={operator} revision={automationSessionRevision}
          onClose={() => setWizardOpen(false)} onCommit={fetchData} />
      )}
    </div>
  );
};

export default SuperAdminDashboard;
