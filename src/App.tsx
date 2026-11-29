import { lazy, Suspense, useState } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, Outlet, useSearchParams } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { SidebarProvider } from "@/contexts/SidebarContext";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { CommunicationsAgreementGate } from "@/components/auth/CommunicationsAgreementGate";
import type { CommunicationsAgreement } from "@/lib/communicationsAgreement";
import CommunicationsTermsPage from "./pages/CommunicationsTermsPage";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { NotificationProvider } from "@/contexts/NotificationContext";
import { CalendarProvider } from "@/contexts/CalendarContext";
import { BrandingProvider } from "@/contexts/BrandingContext";
import {InboundsVoiceBoundary,InboundsDocument} from "@/components/inbounds/InboundsVoiceBoundary";
import InboundsPage from "@/pages/InboundsPage";
import { PendingSmsAuthorityBridge } from "@/components/messaging/PendingSmsAuthorityBridge";
import AppLayout from "@/components/layout/AppLayout";
import Dashboard from "./pages/Dashboard";
import DialerPage from "./pages/DialerPage";
import Contacts from "./pages/Contacts";
import ImportLeadsPage from "./pages/ImportLeadsPage";
import Conversations from "./pages/Conversations";
import CalendarPage from "./pages/CalendarPage";

import Campaigns from "./pages/Campaigns";

import CampaignDetail from "./pages/CampaignDetail";
import Leaderboard from "./pages/Leaderboard";
import AIAgentsPage from "./pages/AIAgentsPage";
import AIAgentCreate from "./pages/AIAgentCreate";
import Training from "./pages/Training";
import CarriersPage from "@/pages/CarriersPage";
import Resources from "./pages/Resources";
import AppLinkEmbedPage from "./pages/AppLinkEmbedPage";
import SettingsPage from "./pages/SettingsPage";
import WorkflowBuilder from "./components/settings/WorkflowBuilder";
import CommissionsPage from "./pages/CommissionsPage";
import AgentProfile from "./pages/AgentProfile";
import LoginPage from "./pages/LoginPage";
import SignupPage from "./pages/SignupPage";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import NotFound from "./pages/NotFound";
import LandingPage from "./pages/LandingPage";
import PrivacyPolicyPage from "./pages/PrivacyPolicyPage";
import TermsOfServicePage from "./pages/TermsOfServicePage";
import EmailUnsubscribePage from "./pages/EmailUnsubscribePage";
import LandingPageTest1 from "./pages/LandingPageTest1";
const LandingPageV2 = lazy(() => import("./pages/LandingPageV2"));
const Reports = lazy(() => import("./pages/Reports"));
import PricingPage from "./pages/PricingPage";
import ContactPage from "./pages/ContactPage";
import AcceptInvitePage from "@/pages/AcceptInvitePage";
import AcceptGroupInvite from "@/pages/AcceptGroupInvite";
import ConfirmationPage from "@/pages/ConfirmationPage";
import AuthCallback from "@/pages/AuthCallback";
import OnboardingPage from "./pages/OnboardingPage";
import OnboardingLoadingState from "@/components/onboarding/OnboardingLoadingState";
import { needsAppOnboardingWizard } from "@/lib/onboarding-wizard";
import { useWelcomeEmailTrigger } from "@/hooks/useWelcomeEmailTrigger";
import { resolvePostAuthDestination } from "@/lib/safe-redirect";
import SuperAdminDashboard from "@/pages/SuperAdminDashboard";
import SuperAdminOrgDetail from "@/pages/SuperAdminOrgDetail";
import SuperAdminRoute from "@/components/auth/SuperAdminRoute";
import PlatformAdminRoute from "@/components/auth/PlatformAdminRoute";
import ControlCenterLayout from "@/components/control-center/ControlCenterLayout";
import ControlCenterOverviewPage from "@/pages/control-center/ControlCenterOverviewPage";
import ControlCenterFeaturesPage from "@/pages/control-center/ControlCenterFeaturesPage";
import ControlCenterIssuesPage from "@/pages/control-center/ControlCenterIssuesPage";
import ControlCenterHealthPage from "@/pages/control-center/ControlCenterHealthPage";
import AITestingPage from "@/pages/AITestingPage";
import ContactDeepLinkPage from "./pages/ContactDeepLinkPage";
import PageGuard from "@/components/PageGuard";

import { AppErrorBoundaryWrapper } from "@/components/error/AppErrorBoundary";
import ControlCenterRuntimePage from "@/pages/control-center/ControlCenterRuntimePage";
import ControlCenterTrackerPage from "@/pages/control-center/ControlCenterTrackerPage";

const queryClient = new QueryClient();

// Route gate for /onboarding. Named `OnboardingRouteGate` so it is not confused
// with the wizard's visual shell (`@/components/onboarding/OnboardingShell`).
const OnboardingRouteGate: React.FC = () => {
  const { isAuthenticated, isLoading, user } = useAuth();
  // Freshly-confirmed signups land here, not in AppLayout, so the one-time
  // welcome trigger must also run from the onboarding shell — otherwise a
  // user who never finishes the wizard never receives a welcome email.
  useWelcomeEmailTrigger();
  if (isLoading) return <OnboardingLoadingState />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (!needsAppOnboardingWizard(user)) return <Navigate to="/dashboard" replace />;
  return <OnboardingPage />;
};

const PublicRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, isLoading, isBuildingOrganization, user } = useAuth();
  const [searchParams] = useSearchParams();
  if (isLoading || isBuildingOrganization) return null;
  // An already-authenticated visitor is redirected here BEFORE the login page mounts,
  // so the validated `?redirect=` must be honored at this sink too — otherwise the
  // group-invite return path is lost for anyone with a live session.
  if (isAuthenticated) {
    return <Navigate to={resolvePostAuthDestination(user, searchParams.get("redirect"))} replace />;
  }
  return <>{children}</>;
};

// This client and every CRM data/provider subscription live for a single verified account and agency.
function CrmProviders({ grant }: { grant: CommunicationsAgreement }) {
  const { user, realProfile, isLoading, logout } = useAuth();
  const [client] = useState(() => new QueryClient());
  if (isLoading) return <OnboardingLoadingState />;
  if (!user || user.id !== grant.actor_id) return <Navigate to="/login" replace />;
  if (!realProfile || realProfile.id !== grant.actor_id || realProfile.organization_id !== grant.organization_id) {
    return (
      <main className="grid min-h-screen place-items-center bg-background p-6 text-foreground">
        <div className="space-y-4">
          <p role="status">We couldn’t verify your agency profile.</p>
          <button type="button" className="mr-4 underline" onClick={() => window.location.reload()}>Try again</button>
          <button type="button" className="underline" onClick={() => void logout().catch(() => undefined)}>Sign out</button>
        </div>
      </main>
    );
  }
  return (
    <QueryClientProvider client={client}>
      <BrandingProvider>
        <NotificationProvider>
          <CalendarProvider>
            <InboundsVoiceBoundary>
              <SidebarProvider>
                <PendingSmsAuthorityBridge releaseOnUnmount />
                <AppErrorBoundaryWrapper><Outlet /></AppErrorBoundaryWrapper>
              </SidebarProvider>
            </InboundsVoiceBoundary>
          </CalendarProvider>
        </NotificationProvider>
      </BrandingProvider>
    </QueryClientProvider>
  );
}

function GroupInviteRoute() {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <OnboardingLoadingState />;
  if (!isAuthenticated) return <AcceptGroupInvite />;
  return <CommunicationsAgreementGate>{() => <AcceptGroupInvite />}</CommunicationsAgreementGate>;
}

function AgreementRoute() {
  const { logout } = useAuth();
  return (
    <CommunicationsAgreementGate>
      {grant => (
        <AuthProvider key={grant.organization_id} crmActorId={grant.actor_id} signOutSession={logout}>
          <CrmProviders grant={grant} />
        </AuthProvider>
      )}
    </CommunicationsAgreementGate>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider attribute="class" defaultTheme="light" storageKey="agentflow-theme">
      <TooltipProvider>
        <AuthProvider crmActorId={null}>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <Routes>
              <Route element={<AppErrorBoundaryWrapper><Outlet /></AppErrorBoundaryWrapper>}>
                <Route path="/login" element={<PublicRoute><LoginPage /></PublicRoute>} />
                <Route path="/signup" element={<PublicRoute><SignupPage /></PublicRoute>} />
                <Route path="/confirmation" element={<PublicRoute><ConfirmationPage /></PublicRoute>} />
                <Route path="/accept-invite" element={<PublicRoute><AcceptInvitePage /></PublicRoute>} />
                <Route path="/accept-group-invite" element={<GroupInviteRoute />} />
                <Route path="/forgot-password" element={<PublicRoute><ForgotPassword /></PublicRoute>} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/auth/callback" element={<AuthCallback />} />
                <Route path="/" element={<LandingPage />} />
                <Route path="/privacy" element={<PrivacyPolicyPage />} />
                <Route path="/terms" element={<TermsOfServicePage />} />
                <Route path="/email/unsubscribe" element={<EmailUnsubscribePage />} />
                <Route path="/homepagetest1" element={<LandingPageTest1 />} />
                {/* Retired comparison route — kept as a redirect so shared links keep working. */}
                <Route path="/logintest1" element={<Navigate to="/login" replace />} />
                <Route path="/pricing" element={<PricingPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/communications-terms" element={<CommunicationsTermsPage />} />
                <Route path="*" element={<NotFound />} />
              </Route>
              <Route element={<AgreementRoute />}>
                <Route path="/onboarding" element={<OnboardingRouteGate />} />
                {/* Internal concept preview only; never expose to general users. */}
                <Route path="/homepage-v2" element={<SuperAdminRoute><Suspense fallback={<div role="status" className="flex min-h-screen items-center justify-center bg-[#060c17] text-white">Loading private preview…</div>}><LandingPageV2 /></Suspense></SuperAdminRoute>} />
                <Route path="/inbounds" element={<ProtectedRoute><PageGuard pageName="Dialer"><InboundsDocument><InboundsPage /></InboundsDocument></PageGuard></ProtectedRoute>} />
                <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
                  <Route path="/dashboard" element={<PageGuard pageName="Dashboard"><Dashboard /></PageGuard>} />
                  <Route path="/dialer" element={<PageGuard pageName="Dialer"><DialerPage /></PageGuard>} />
                  <Route path="/contacts" element={<PageGuard pageName="Contacts"><Contacts /></PageGuard>} />
                  <Route path="/contacts/import" element={<PageGuard pageName="Contacts" contactsPermission="contacts.leads.import"><ImportLeadsPage /></PageGuard>} />
                  <Route path="/leads/:id" element={<PageGuard pageName="Contacts"><ContactDeepLinkPage contactType="lead" /></PageGuard>} />
                  <Route path="/clients/:id" element={<PageGuard pageName="Contacts"><ContactDeepLinkPage contactType="client" /></PageGuard>} />
                  <Route path="/recruits/:id" element={<PageGuard pageName="Contacts"><ContactDeepLinkPage contactType="recruit" /></PageGuard>} />
                  <Route path="/conversations" element={<PageGuard pageName="Conversations"><Conversations /></PageGuard>} />
                  <Route path="/calendar" element={<PageGuard pageName="Calendar"><CalendarPage /></PageGuard>} />
                  <Route path="/campaigns" element={<PageGuard pageName="Campaigns"><Campaigns /></PageGuard>} />
                  <Route path="/campaigns/:id" element={<PageGuard pageName="Campaigns"><CampaignDetail /></PageGuard>} />
                  <Route path="/leaderboard" element={<PageGuard pageName="Leaderboard"><Leaderboard /></PageGuard>} />
                  <Route path="/reports" element={<PageGuard pageName="Reports"><Suspense fallback={<div role="status" className="p-6 text-sm text-muted-foreground">Loading Reports…</div>}><Reports /></Suspense></PageGuard>} />
                  <Route path="/ai-agents" element={<PageGuard pageName="AI Agents"><AIAgentsPage /></PageGuard>} />
                  <Route path="/ai-agents/new" element={<PageGuard pageName="AI Agents"><AIAgentCreate /></PageGuard>} />
                  <Route path="/carriers" element={<PageGuard pageName="Carriers"><CarriersPage /></PageGuard>} />
                  <Route path="/training" element={<PageGuard pageName="Training"><Training /></PageGuard>} />
                  <Route path="/resources" element={<PageGuard pageName="Resources"><Resources /></PageGuard>} />
                  <Route path="/commissions/:tab?" element={<CommissionsPage />} />
                  {/* The former Commission Calculator address opens the Calculator tab, so saved links keep working. */}
                  <Route path="/commission-calculator" element={<Navigate to="/commissions/calculator" replace />} />
                  <Route path="/app-link/:linkId" element={<AppLinkEmbedPage />} />
                  <Route path="/automations" element={<WorkflowBuilder />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/agent-profile" element={<AgentProfile />} />
                  <Route path="/ai-testing" element={<SuperAdminRoute><AITestingPage /></SuperAdminRoute>} />
                  <Route path="/super-admin" element={<SuperAdminRoute><SuperAdminDashboard /></SuperAdminRoute>} />
                  <Route path="/super-admin/organizations/:id" element={<SuperAdminRoute><SuperAdminOrgDetail /></SuperAdminRoute>} />
                </Route>
                <Route element={<PlatformAdminRoute><ControlCenterLayout /></PlatformAdminRoute>}>
                  <Route path="/control-center" element={<ControlCenterOverviewPage />} />
                  <Route path="/control-center/features" element={<ControlCenterFeaturesPage />} />
                  <Route path="/control-center/issues" element={<ControlCenterIssuesPage />} />
                  <Route path="/control-center/health" element={<ControlCenterHealthPage />} />
                  <Route path="/control-center/runtime" element={<ControlCenterRuntimePage />} />
                  <Route path="/control-center/tracker" element={<ControlCenterTrackerPage />} />
                </Route>
              </Route>
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
