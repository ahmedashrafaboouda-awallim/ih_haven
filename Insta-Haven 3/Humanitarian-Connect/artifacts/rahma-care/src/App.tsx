import { useEffect, useState, lazy, Suspense } from "react";
import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { RouteMeta } from "@/lib/seo";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import A11yAnnouncer from "@/components/A11yAnnouncer";
import InstallPwaPrompt from "@/components/InstallPwaPrompt";
import { TooltipProvider } from "@/components/ui/tooltip";
import { setAuthTokenGetter } from "@workspace/api-client-react";
import { LanguageProvider, useLanguage } from "./lib/i18n";
import { ThemeProvider } from "./lib/theme";
import { motion } from "framer-motion";
import { usePrefersReducedMotion } from "@/hooks/useMotion";
import { CustomCursor } from "@/components/motion/CustomCursor";

function SkipToContent() {
  const { isRtl } = useLanguage();
  return (
    <a href="#main-content" className="skip-link">
      {isRtl ? "تخطّي إلى المحتوى" : "Skip to content"}
    </a>
  );
}

// Shell / always-mounted components — kept eager (small, render outside <Switch>).
import VoiceEmergencyButton from "./components/VoiceEmergencyButton";
import WhatsAppFloat from "./components/WhatsAppFloat";
import CrisisBanner from "./components/CrisisBanner";
import RequirePermission from "./components/RequirePermission";
import RouteErrorBoundary from "./components/RouteErrorBoundary";
import RahmaMark from "./components/brand/RahmaMark";
import OfflineBanner from "./components/OfflineBanner";
import GlobalSearch from "./components/GlobalSearch";
import OfflineSyncBanner from "./components/OfflineSyncBanner";

// Route-level pages — lazy-loaded so each becomes its own async chunk,
// shrinking the initial entry bundle (critical for offline PWA on slow networks).
const Home = lazy(() => import("./pages/Home"));
const RequestAid = lazy(() => import("./pages/RequestAid"));
const VoiceRequestAid = lazy(() => import("./pages/VoiceRequestAid"));
const FamilyBridge = lazy(() => import("./pages/FamilyBridge"));
const VerifiedEyewitness = lazy(() => import("./pages/VerifiedEyewitness"));
const MedicalBridge = lazy(() => import("./pages/MedicalBridge"));
const TrustRoom = lazy(() => import("./pages/TrustRoom"));
const DecisionMap = lazy(() => import("./pages/DecisionMap"));
const Partner = lazy(() => import("./pages/Partner"));
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const ChangePassword = lazy(() => import("./pages/ChangePassword"));
const Dashboard = lazy(() => import("./pages/dashboard/Dashboard"));
const CommandCenter = lazy(() => import("./pages/dashboard/CommandCenter"));
const Cases = lazy(() => import("./pages/dashboard/Cases"));
const AdminTasks = lazy(() => import("./pages/dashboard/AdminTasks"));
const CaseDetail = lazy(() => import("./pages/dashboard/CaseDetail"));
const CasePrint = lazy(() => import("./pages/dashboard/CasePrint"));
const Responders = lazy(() => import("./pages/dashboard/Responders"));
const MyListing = lazy(() => import("./pages/dashboard/MyListing"));
const AccountSettings = lazy(() => import("./pages/dashboard/AccountSettings"));
const MyDocuments = lazy(() => import("./pages/dashboard/MyDocuments"));
const MyAppeals = lazy(() => import("./pages/dashboard/MyAppeals"));
const AppealsAdmin = lazy(() => import("./pages/dashboard/AppealsAdmin"));
const Appeals = lazy(() => import("./pages/Appeals"));
const SponsorAFamily = lazy(() => import("./pages/SponsorAFamily"));
const Support = lazy(() => import("./pages/Support"));
const MyFamilies = lazy(() => import("./pages/dashboard/MyFamilies"));
const FamiliesAdmin = lazy(() => import("./pages/dashboard/FamiliesAdmin"));
const DailyBrief = lazy(() => import("./pages/DailyBrief"));
const DailyBriefsAdmin = lazy(() => import("./pages/dashboard/DailyBriefsAdmin"));
const LettersToGaza = lazy(() => import("./pages/LettersToGaza"));
const LettersAdmin = lazy(() => import("./pages/dashboard/LettersAdmin"));
const VoicesFromGaza = lazy(() => import("./pages/VoicesFromGaza"));
const VoicesAdmin = lazy(() => import("./pages/dashboard/VoicesAdmin"));
const MyVoices = lazy(() => import("./pages/dashboard/MyVoices"));
const BridgeOfSolidarity = lazy(() => import("./pages/BridgeOfSolidarity"));
const BridgesAdmin = lazy(() => import("./pages/dashboard/BridgesAdmin"));
const Assignments = lazy(() => import("./pages/dashboard/Assignments"));
const UsersPage = lazy(() => import("./pages/dashboard/Users"));
const Partnerships = lazy(() => import("./pages/dashboard/Partnerships"));
const Audit = lazy(() => import("./pages/dashboard/Audit"));
const Diagnostics = lazy(() => import("./pages/dashboard/Diagnostics"));
const AiAssistant = lazy(() => import("./pages/dashboard/AiAssistant"));
const DataCenter = lazy(() => import("./pages/dashboard/DataCenter"));
const Accounting = lazy(() => import("./pages/dashboard/Accounting"));
const PermissionsSim = lazy(() => import("./pages/dashboard/PermissionsSim"));
const ReportsCenter = lazy(() => import("./pages/dashboard/ReportsCenter"));
const StaffQueue = lazy(() => import("./pages/dashboard/StaffQueue"));
const Settings = lazy(() => import("./pages/dashboard/Settings"));
const AuditAlerts = lazy(() => import("./pages/dashboard/AuditAlerts"));
const TrackCase = lazy(() => import("./pages/TrackCase"));
const YourImpact = lazy(() => import("./pages/YourImpact"));
const Transparency = lazy(() => import("./pages/Transparency"));
const MyFile = lazy(() => import("./pages/MyFile"));
const MyThings = lazy(() => import("./pages/MyThings"));
const StartHere = lazy(() => import("./pages/StartHere"));
const CasePassport = lazy(() => import("./pages/CasePassport"));
const GazaAtlas = lazy(() => import("./pages/GazaAtlas"));
const EmailChangeConfirm = lazy(() => import("./pages/EmailChangeConfirm"));
const EmailChangeRevoke = lazy(() => import("./pages/EmailChangeRevoke"));
const Services = lazy(() => import("./pages/Services"));
const Offerings = lazy(() => import("./pages/Offerings"));
const OfferingDetail = lazy(() => import("./pages/OfferingDetail"));
const Projects = lazy(() => import("./pages/Projects"));
const ProjectDetail = lazy(() => import("./pages/ProjectDetail"));
const Compare = lazy(() => import("./pages/Compare"));
const Partners = lazy(() => import("./pages/Partners"));
const Contact = lazy(() => import("./pages/Contact"));
const Impact = lazy(() => import("./pages/Impact"));
const Careers = lazy(() => import("./pages/Careers"));
const HumanitarianAtlas = lazy(() => import("./pages/HumanitarianAtlas"));
const HumanitarianOrgDetail = lazy(() => import("./pages/HumanitarianOrgDetail"));
const ForPartners = lazy(() => import("./pages/ForPartners"));
const GazaReality = lazy(() => import("./pages/GazaReality"));
const LiveServices = lazy(() => import("./pages/LiveServices"));
const About = lazy(() => import("./pages/About"));
const Protocol = lazy(() => import("./pages/Protocol"));
const Launch = lazy(() => import("./pages/Launch"));
const Press = lazy(() => import("./pages/Press"));
const Access = lazy(() => import("./pages/Access"));
const Help = lazy(() => import("./pages/Help"));
const LocationsAdmin = lazy(() => import("./pages/dashboard/Locations"));
const Martyrs = lazy(() => import("./pages/Martyrs"));
const Carriers = lazy(() => import("./pages/Carriers"));
const Recital = lazy(() => import("./pages/Recital"));
const MartyrsAdmin = lazy(() => import("./pages/dashboard/MartyrsAdmin"));
const Reunification = lazy(() => import("./pages/Reunification"));
const MedicalEvacuation = lazy(() => import("./pages/MedicalEvacuation"));
const MedicalEvacuationTrack = lazy(() => import("./pages/MedicalEvacuationTrack"));
const MedicalEvacuationsAdmin = lazy(() => import("./pages/dashboard/MedicalEvacuationsAdmin"));
const Shelters = lazy(() => import("./pages/Shelters"));
const PersonalNeeds = lazy(() => import("./pages/PersonalNeeds"));
const SheltersAdmin = lazy(() => import("./pages/dashboard/SheltersAdmin"));
const PersonalNeedsAdmin = lazy(() => import("./pages/dashboard/PersonalNeedsAdmin"));
const AidDistributions = lazy(() => import("./pages/AidDistributions"));
const AidDistributionDetail = lazy(() => import("./pages/AidDistributionDetail"));
const AidDistributionsAdmin = lazy(() => import("./pages/dashboard/AidDistributionsAdmin"));
const VolunteerShifts = lazy(() => import("./pages/VolunteerShifts"));
const ShiftsAdmin = lazy(() => import("./pages/dashboard/ShiftsAdmin"));
const Incidents = lazy(() => import("./pages/Incidents"));
const IncidentsAdmin = lazy(() => import("./pages/dashboard/IncidentsAdmin"));
const MentalHealth = lazy(() => import("./pages/MentalHealth"));
const MentalHealthAdmin = lazy(() => import("./pages/dashboard/MentalHealthAdmin"));
const MatchesAdmin = lazy(() => import("./pages/dashboard/MatchesAdmin"));
const Vault = lazy(() => import("./pages/Vault"));
const VaultAdmin = lazy(() => import("./pages/dashboard/VaultAdmin"));
const ContentHub = lazy(() => import("./pages/dashboard/ContentHub"));
const MyOrgs = lazy(() => import("./pages/dashboard/MyOrgs"));
const OrgProfile = lazy(() => import("./pages/OrgProfile"));
const OrgAdmin = lazy(() => import("./pages/OrgAdmin"));
const OrgTeam = lazy(() => import("./pages/OrgTeam"));
const OrgProfileEditor = lazy(() => import("./pages/OrgProfileEditor"));
const InviteAccept = lazy(() => import("./pages/InviteAccept"));
const OrgIntake = lazy(() => import("./pages/OrgIntake"));
const TrustRoomDashboard = lazy(() => import("./pages/TrustRoomDashboard"));
const TrustMethodology = lazy(() => import("./pages/TrustMethodology"));
const TrustAudit = lazy(() => import("./pages/TrustAudit"));
// DecisionMapV2 shares the same module as DecisionMap (same default export).
const DecisionMapV2 = DecisionMap;
const VoiceIntake = lazy(() => import("./pages/VoiceIntake"));
const Pricing = lazy(() => import("./pages/Pricing"));
const TrustLeaderboard = lazy(() => import("./pages/TrustLeaderboard"));
const TrustScoreExplained = lazy(() => import("./pages/TrustScoreExplained"));
const PublicLedger = lazy(() => import("./pages/PublicLedger"));
const LedgerVerify = lazy(() => import("./pages/LedgerVerify"));
const Developers = lazy(() => import("./pages/Developers"));
const OrgCredentials = lazy(() => import("./pages/OrgCredentials"));
const OrgDeveloper = lazy(() => import("./pages/OrgDeveloper"));
const SsoSuccess = lazy(() => import("./pages/SsoSuccess"));
const AdminBilling = lazy(() => import("./pages/AdminBilling"));
const SignupOrg = lazy(() => import("./pages/SignupOrg"));
const DonorSignup = lazy(() => import("./pages/DonorSignup"));
const Marketplace = lazy(() => import("./pages/Marketplace"));
const Federations = lazy(() => import("./pages/Federations"));
const FederationDetail = lazy(() => import("./pages/FederationDetail"));
const CrisisMode = lazy(() => import("./pages/CrisisMode"));
const Council = lazy(() => import("./pages/Council"));
const CouncilProposals = lazy(() => import("./pages/CouncilProposals"));
const CaseStudies = lazy(() => import("./pages/CaseStudies"));
const NetworkPage = lazy(() => import("./pages/Network"));
const Security = lazy(() => import("./pages/Security"));
const SystemMap = lazy(() => import("./pages/SystemMap"));
const Trust = lazy(() => import("./pages/Trust"));
const Privacy = lazy(() => import("./pages/Privacy"));
const MyPrivacyData = lazy(() => import("./pages/MyPrivacyData"));
const DsarAdmin = lazy(() => import("./pages/DsarAdmin"));
const SuperAdmin = lazy(() => import("./pages/dashboard/SuperAdmin"));
const Feedback = lazy(() => import("./pages/Feedback"));
const SitRep = lazy(() => import("./pages/SitRep"));
const NotFound = lazy(() => import("./pages/not-found"));
const Inbox = lazy(() => import("./pages/Inbox"));
const Notifications = lazy(() => import("./pages/Notifications"));
const RebuildOS = lazy(() => import("./pages/RebuildOS"));
const RebuildPermit = lazy(() => import("./pages/RebuildPermit"));
const AidBlockTracker = lazy(() => import("./pages/AidBlockTracker"));
const Howeity = lazy(() => import("./pages/Howeity"));
const Dawaee = lazy(() => import("./pages/Dawaee"));
const Dawri = lazy(() => import("./pages/Dawri"));
const AtherAi = lazy(() => import("./pages/dashboard/AtherAi"));
const DawriScanner = lazy(() => import("./pages/dashboard/DawriScanner"));
const WorkspaceOS = lazy(() => import("./pages/dashboard/WorkspaceOS"));
const GoalsTracker = lazy(() => import("./pages/dashboard/GoalsTracker"));
const PlatformPlansConsole = lazy(() => import("./pages/dashboard/PlatformPlansConsole"));
const StaffManagement = lazy(() => import("./pages/dashboard/StaffManagement"));
const GovernmentHub = lazy(() => import("./pages/dashboard/GovernmentHub"));


// View Transitions API — smooth cross-page animations
function useViewTransitions() {
  const [location] = useLocation();
  useEffect(() => {
    // Trigger view transition on route changes
    if (!document.startViewTransition) return;
    // The transition is started by the router; we add the class to enable CSS
    document.documentElement.classList.add("vt-active");
    const t = setTimeout(() => {
      document.documentElement.classList.remove("vt-active");
    }, 400);
    return () => clearTimeout(t);
  }, [location]);
}

function ViewTransitionHelper() {
  useViewTransitions();
  return null;
}

const queryClient = new QueryClient();

// Configure the custom fetch to use our auth token
setAuthTokenGetter(() => {
  return localStorage.getItem("rahma_token");
});

// Fallback shown while a lazy route chunk is being fetched. Minimal, centered,
// and RTL-safe (no directional positioning) so it reads correctly in Arabic.
function RouteFallback() {
  return (
    <div
      className="min-h-[60vh] flex flex-col items-center justify-center gap-4"
      role="status"
      aria-live="polite"
    >
      <RahmaMark className="h-10 w-10 text-primary motion-safe:animate-pulse" />
      <div className="h-1 w-24 rounded-full bg-primary/10 rc-shimmer overflow-hidden" />
      <span className="sr-only">جارٍ التحميل…</span>
    </div>
  );
}

function Router({ customOrg }: { customOrg: any }) {
  const [location] = useLocation();
  const reduced = usePrefersReducedMotion();
  return (
    <Suspense fallback={<RouteFallback />}>
    <motion.div
      key={location}
      initial={reduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
    >
    <Switch>
      <Route path="/">
        {customOrg ? <OrgIntake customSlug={customOrg.slug} /> : <Home />}
      </Route>
      <Route path="/about" component={About} />
      <Route path="/protocol" component={Protocol} />
      <Route path="/launch" component={Launch} />
      <Route path="/press" component={Press} />
      <Route path="/access" component={Access} />
      <Route path="/help" component={Help} />
      <Route path="/request-aid" component={RequestAid} />
      <Route path="/request-aid/voice" component={VoiceRequestAid} />
      <Route path="/track" component={TrackCase} />
      <Route path="/your-impact" component={YourImpact} />
      <Route path="/transparency" component={Transparency} />
      <Route path="/where-your-money-goes" component={Transparency} />
      <Route path="/my-file" component={MyFile} />
      <Route path="/me" component={MyThings} />
      <Route path="/my-things" component={MyThings} />
      <Route path="/start" component={StartHere} />
      <Route path="/how-it-works" component={StartHere} />
      <Route path="/case/:trackingCode/passport" component={CasePassport} />
      <Route path="/inbox" component={Inbox} />
      <Route path="/services" component={Services} />
      <Route path="/services/:slug" component={Services} />
      <Route path="/offerings" component={Offerings} />
      <Route path="/offerings/:slug" component={OfferingDetail} />
      <Route path="/projects" component={Projects} />
      <Route path="/projects/:slug" component={ProjectDetail} />
      <Route path="/compare" component={Compare} />
      <Route path="/partners" component={Partners} />
      <Route path="/contact" component={Contact} />
      <Route path="/impact" component={Impact} />
      <Route path="/careers" component={Careers} />
      <Route path="/orgs" component={HumanitarianAtlas} />
      <Route path="/orgs/:id" component={HumanitarianOrgDetail} />
      <Route path="/for-partners" component={ForPartners} />
      <Route path="/gaza-reality" component={GazaReality} />
      <Route path="/gaza" component={GazaAtlas} />
      <Route path="/live-services" component={LiveServices} />
      <Route path="/martyrs" component={Martyrs} />
      <Route path="/carriers" component={Carriers} />
      <Route path="/recital" component={Recital} />
      <Route path="/appeals" component={Appeals} />
      <Route path="/sponsor-a-family" component={SponsorAFamily} />
      <Route path="/support" component={Support} />
      <Route path="/give" component={Support} />
      <Route path="/donate" component={Support} />
      <Route path="/daily-brief" component={DailyBrief} />
      <Route path="/letters-to-gaza" component={LettersToGaza} />
      <Route path="/voices-from-gaza" component={VoicesFromGaza} />
      <Route path="/reunification" component={Reunification} />
      <Route path="/shelters" component={Shelters} />
      <Route path="/needs" component={PersonalNeeds} />
      <Route path="/medical-evacuation" component={MedicalEvacuation} />
      <Route path="/medical-evacuation/track/:code" component={MedicalEvacuationTrack} />
      <Route path="/distributions" component={AidDistributions} />
      <Route path="/distributions/:id" component={AidDistributionDetail} />
      <Route path="/volunteer" component={VolunteerShifts} />
      <Route path="/security" component={Security} />
      <Route path="/system" component={SystemMap} />
      <Route path="/system-map" component={SystemMap} />
      <Route path="/pricing" component={Pricing} />
      <Route path="/signup/org" component={SignupOrg} />
      <Route path="/signup/donor" component={DonorSignup} />
      <Route path="/marketplace" component={Marketplace} />
      <Route path="/federations" component={Federations} />
      <Route path="/federations/:slug" component={FederationDetail} />
      <Route path="/crisis-mode" component={CrisisMode} />
      <Route path="/council/proposals" component={CouncilProposals} />
      <Route path="/council" component={Council} />
      <Route path="/case-studies" component={CaseStudies} />
      <Route path="/network" component={NetworkPage} />
      <Route path="/ledger/verify" component={LedgerVerify} />
      <Route path="/ledger" component={PublicLedger} />
      <Route path="/developers" component={Developers} />
      <Route path="/trust/leaderboard" component={TrustLeaderboard} />
      <Route path="/trust/score-explained" component={TrustScoreExplained} />
      <Route path="/trust/methodology" component={TrustMethodology} />
      <Route path="/trust/audit" component={TrustAudit} />
      <Route path="/trust" component={TrustRoomDashboard} />
      <Route path="/org/:slug/credentials" component={OrgCredentials} />
      <Route path="/trust-hub" component={Trust} />
      <Route path="/map" component={DecisionMapV2} />
      <Route path="/sos" component={VoiceIntake} />
      <Route path="/invite/:token" component={InviteAccept} />
      <Route path="/r/:slug" component={OrgIntake} />
      <Route path="/feedback/:token" component={Feedback} />
      <Route path="/privacy/my-data" component={MyPrivacyData} />
      <Route path="/admin/dsar">
        <RequirePermission permission="users:read" role="super_admin">
          <DsarAdmin />
        </RequirePermission>
      </Route>
      <Route path="/privacy" component={Privacy} />
      <Route path="/sitrep" component={SitRep} />
      <Route path="/partner" component={Partner} />
      <Route path="/auth/sso-success" component={SsoSuccess} />
      <Route path="/login" component={Login} />
      <Route path="/register" component={Register} />
      <Route path="/change-password" component={ChangePassword} />
      <Route path="/email-change/confirm" component={EmailChangeConfirm} />
      <Route path="/email-change/revoke" component={EmailChangeRevoke} />
      <Route path="/incidents" component={Incidents} />
      <Route path="/family-bridge" component={FamilyBridge} />
      <Route path="/eyewitness" component={VerifiedEyewitness} />
      <Route path="/medical-bridge" component={MedicalBridge} />
      <Route path="/trust-room" component={TrustRoom} />
      <Route path="/decision-map" component={DecisionMap} />
      <Route path="/mental-health" component={MentalHealth} />
      <Route path="/vault" component={Vault} />
      <Route path="/notifications" component={Notifications} />
      <Route path="/rebuild" component={RebuildOS} />
      <Route path="/rebuild/permit" component={RebuildPermit} />
      <Route path="/rebuild/tracker" component={AidBlockTracker} />
      <Route path="/howeity" component={Howeity} />
      <Route path="/dawaee" component={Dawaee} />
      <Route path="/dawri" component={Dawri} />
      <Route path="/gov/dashboard" component={GovernmentHub} />


      {/* Protected Routes */}
      <Route path="/dashboard" component={Dashboard} />
      <Route path="/dashboard/command">
        <RequirePermission permission="users:read" role="super_admin"><CommandCenter /></RequirePermission>
      </Route>
      <Route path="/dashboard/tasks">
        <RequirePermission permission="tasks:read"><AdminTasks /></RequirePermission>
      </Route>
      <Route path="/dashboard/super-admin">
        <RequirePermission permission="users:read" role="super_admin"><SuperAdmin /></RequirePermission>
      </Route>
      <Route path="/dashboard/cases">
        <RequirePermission permission="cases:read"><Cases /></RequirePermission>
      </Route>
      <Route path="/dashboard/cases/:id/print">
        <RequirePermission permission="cases:read"><CasePrint /></RequirePermission>
      </Route>
      <Route path="/dashboard/cases/:id">
        <RequirePermission permission="cases:read"><CaseDetail /></RequirePermission>
      </Route>
      <Route path="/dashboard/responders">
        <RequirePermission permission="responders:read"><Responders /></RequirePermission>
      </Route>
      <Route path="/dashboard/my-listing">
        <RequirePermission permission="responders:write"><MyListing /></RequirePermission>
      </Route>
      <Route path="/dashboard/account" component={AccountSettings} />
      <Route path="/dashboard/my-documents" component={MyDocuments} />
      <Route path="/dashboard/my-appeals">
        <RequirePermission permission="responders:write"><MyAppeals /></RequirePermission>
      </Route>
      <Route path="/dashboard/appeals">
        <RequirePermission permission="partnerships:read"><AppealsAdmin /></RequirePermission>
      </Route>
      <Route path="/dashboard/my-families">
        <RequirePermission permission="responders:write"><MyFamilies /></RequirePermission>
      </Route>
      <Route path="/dashboard/families">
        <RequirePermission permission="partnerships:read"><FamiliesAdmin /></RequirePermission>
      </Route>
      <Route path="/dashboard/daily-briefs">
        <RequirePermission permission="partnerships:read"><DailyBriefsAdmin /></RequirePermission>
      </Route>
      <Route path="/dashboard/letters">
        <RequirePermission permission="partnerships:read"><LettersAdmin /></RequirePermission>
      </Route>
      <Route path="/dashboard/voices">
        <RequirePermission permission="partnerships:read"><VoicesAdmin /></RequirePermission>
      </Route>
      <Route path="/dashboard/my-voices">
        <RequirePermission permission="responders:write"><MyVoices /></RequirePermission>
      </Route>
      <Route path="/bridge-of-solidarity" component={BridgeOfSolidarity} />
      <Route path="/dashboard/bridges">
        <RequirePermission permission="partnerships:read"><BridgesAdmin /></RequirePermission>
      </Route>
      <Route path="/dashboard/assignments">
        <RequirePermission permission="assignments:read"><Assignments /></RequirePermission>
      </Route>
      <Route path="/dashboard/users">
        <RequirePermission permission="users:read"><UsersPage /></RequirePermission>
      </Route>
      <Route path="/dashboard/partnerships">
        <RequirePermission permission="partnerships:read"><Partnerships /></RequirePermission>
      </Route>
      <Route path="/dashboard/audit">
        <RequirePermission permission="audit:read"><Audit /></RequirePermission>
      </Route>
      <Route path="/dashboard/diagnostics">
        <RequirePermission permission="diagnostics:read"><Diagnostics /></RequirePermission>
      </Route>
      <Route path="/dashboard/ai-assistant" component={AiAssistant} />
      <Route path="/dashboard/data-center">
        <RequirePermission permission="dashboard:read"><DataCenter /></RequirePermission>
      </Route>
      <Route path="/dashboard/accounting">
        <RequirePermission permission="dashboard:read"><Accounting /></RequirePermission>
      </Route>
      <Route path="/dashboard/reports">
        <RequirePermission permission="dashboard:read"><ReportsCenter /></RequirePermission>
      </Route>
      <Route path="/dashboard/permissions-sim">
        <RequirePermission permission="dashboard:read"><PermissionsSim /></RequirePermission>
      </Route>
      <Route path="/dashboard/queue" component={StaffQueue} />
      <Route path="/dashboard/ather-ai" component={AtherAi} />
      <Route path="/dashboard/dawri-scanner" component={DawriScanner} />
      <Route path="/dashboard/settings" component={Settings} />
      <Route path="/dashboard/audit-alerts">
        <RequirePermission permission="audit:read"><AuditAlerts /></RequirePermission>
      </Route>
      <Route path="/dashboard/locations">
        <RequirePermission permission="responders:write"><LocationsAdmin /></RequirePermission>
      </Route>
      <Route path="/dashboard/martyrs">
        <RequirePermission permission="users:read"><MartyrsAdmin /></RequirePermission>
      </Route>
      <Route path="/dashboard/medical-evacuations">
        <RequirePermission permission="users:read"><MedicalEvacuationsAdmin /></RequirePermission>
      </Route>
      <Route path="/dashboard/shelters">
        <RequirePermission permission="users:read"><SheltersAdmin /></RequirePermission>
      </Route>
      <Route path="/dashboard/needs">
        <RequirePermission permission="users:read"><PersonalNeedsAdmin /></RequirePermission>
      </Route>
      <Route path="/dashboard/distributions">
        <RequirePermission permission="users:read"><AidDistributionsAdmin /></RequirePermission>
      </Route>
      <Route path="/dashboard/shifts">
        <RequirePermission permission="users:read"><ShiftsAdmin /></RequirePermission>
      </Route>
      <Route path="/dashboard/matches">
        <RequirePermission permission="users:read"><MatchesAdmin /></RequirePermission>
      </Route>
      <Route path="/dashboard/vault">
        <RequirePermission permission="users:read"><VaultAdmin /></RequirePermission>
      </Route>
      <Route path="/dashboard/incidents">
        <RequirePermission permission="users:read"><IncidentsAdmin /></RequirePermission>
      </Route>
      <Route path="/dashboard/mental-health">
        <RequirePermission permission="users:read"><MentalHealthAdmin /></RequirePermission>
      </Route>
      <Route path="/dashboard/content">
        <RequirePermission permission="content:write"><ContentHub /></RequirePermission>
      </Route>
      <Route path="/dashboard/my-orgs">
        <RequirePermission permission="dashboard:read"><MyOrgs /></RequirePermission>
      </Route>
      <Route path="/org/:slug/admin/billing">
        <RequirePermission permission="dashboard:read"><AdminBilling /></RequirePermission>
      </Route>
      <Route path="/org/:slug/admin/team">
        <RequirePermission permission="dashboard:read"><OrgTeam /></RequirePermission>
      </Route>
      <Route path="/org/:slug/admin/developer">
        <RequirePermission permission="dashboard:read"><OrgDeveloper /></RequirePermission>
      </Route>
      <Route path="/org/:slug/admin/profile">
        <RequirePermission permission="dashboard:read"><OrgProfileEditor /></RequirePermission>
      </Route>
      <Route path="/org/:slug/admin/workspaces">
        <RequirePermission permission="dashboard:read"><WorkspaceOS /></RequirePermission>
      </Route>
      <Route path="/org/:slug/admin/goals">
        <RequirePermission permission="dashboard:read"><GoalsTracker /></RequirePermission>
      </Route>
      <Route path="/org/:slug/admin/staff">
        <RequirePermission permission="dashboard:read"><StaffManagement /></RequirePermission>
      </Route>
      <Route path="/org/:slug/admin">
        <RequirePermission permission="dashboard:read"><OrgAdmin /></RequirePermission>
      </Route>
      <Route path="/dashboard/super-admin/plans">
        <RequirePermission permission="users:read" role="super_admin"><PlatformPlansConsole /></RequirePermission>
      </Route>
      <Route path="/org/:slug" component={OrgProfile} />

      <Route component={NotFound} />
    </Switch>
    </motion.div>
    </Suspense>
  );
}

function GlobalVoiceButton() {
  const [location] = useLocation();
  if (location.startsWith("/dashboard") || location.startsWith("/sos")) return null;
  return (
    <>
      <VoiceEmergencyButton />
      <WhatsAppFloat />
    </>
  );
}

type CustomOrg = {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  logoUrl?: string | null;
  customTheme?: {
    primary?: string;
    primaryForeground?: string;
  } | null;
  customDomain?: string | null;
  isActive: boolean;
};

function App() {
  const [customOrg, setCustomOrg] = useState<CustomOrg | null>(null);
  const [loadingDomain, setLoadingDomain] = useState(true);

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const simulatedDomain = urlParams.get("simulate_domain");
    const hostname = simulatedDomain || window.location.hostname;
    
    // Ignore local developments / main host unless simulated
    if (
      !simulatedDomain &&
      (hostname === "localhost" ||
        hostname === "127.0.0.1" ||
        hostname === "builderspalestine.com" ||
        hostname === "www.builderspalestine.com" ||
        hostname.endsWith(".local"))
    ) {
      setLoadingDomain(false);
      return;
    }

    const apiBase = (import.meta.env.BASE_URL || "/").replace(/\/$/, "") + "/api";

    fetch(`${apiBase}/orgs/by-domain?domain=${encodeURIComponent(hostname)}`)
      .then((res) => {
        if (!res.ok) throw new Error("Not a custom domain");
        return res.json();
      })
      .then((data) => {
        const org = data.organization;
        if (org && org.isActive) {
          setCustomOrg(org);
          document.title = `${org.nameEn} · BuildersPalestine`;
          
          if (org.customTheme) {
            const primary = org.customTheme.primary;
            const primaryForeground = org.customTheme.primaryForeground;
            
            if (primary) {
              document.documentElement.style.setProperty("--primary", primary);
              document.documentElement.style.setProperty("--ring", primary);
            }
            if (primaryForeground) {
              document.documentElement.style.setProperty("--primary-foreground", primaryForeground);
            }
          }
        }
      })
      .catch((err) => {
        console.warn("Domain check skipped or failed:", err.message);
      })
      .finally(() => {
        setLoadingDomain(false);
      });
  }, []);

  if (loadingDomain) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center space-y-4">
          <RahmaMark className="h-12 w-12 text-primary motion-safe:animate-pulse mx-auto" />
          <div className="h-1 w-28 rounded-full bg-primary/10 rc-shimmer overflow-hidden mx-auto" />
          <p className="text-sm text-muted-foreground">جارٍ التحميل… · Loading</p>
        </div>
      </div>
    );
  }

  return (
    <ThemeProvider>
      <LanguageProvider>
        <QueryClientProvider client={queryClient}>
          <TooltipProvider>
            <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
              <ViewTransitionHelper />
              <RouteMeta />
              <OfflineBanner />
              <OfflineSyncBanner />
              <CrisisBanner />
              <SkipToContent />
              <CustomCursor />
              <RouteErrorBoundary>
                <Router customOrg={customOrg} />
              </RouteErrorBoundary>
              <GlobalSearch />
              <GlobalVoiceButton />
            </WouterRouter>
            <Toaster />
            <A11yAnnouncer />
            <InstallPwaPrompt />
          </TooltipProvider>
        </QueryClientProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

export default App;
