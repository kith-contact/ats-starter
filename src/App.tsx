// The frame every screen sits in, and the gates in front of it. Which gates
// depends on how the server is set up (it says, in GET /api/session):
//   key mode     the set-up screen (no API key yet), then the password
//   OAuth mode   "Sign in with Kith", then "you're not in this workspace" if Kith ATS says so
//
// To add a screen: write src/pages/YourScreen.tsx, then add it to SCREENS below.
import { useCallback, useEffect, useState, type ComponentType, type FormEvent } from "react";
import { Navigate, NavLink, Route, Routes, useLocation } from "react-router";
import { Activity, BookOpenCheck, Briefcase, Building2, ContactRound, Hammer, Handshake, ListTodo, LogOut, PhoneCall, Target, type LucideIcon } from "lucide-react";
import { Anchor } from "@epicbagel/saas-kit/primitives/anchor";
import { AppLayout } from "@epicbagel/saas-kit/primitives/app-layout";
import {
  Sidebar, SidebarBrand, SidebarContent, SidebarFooter, SidebarFooterActions, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader,
  SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarRail, SidebarSeparator, SidebarTrigger, useSidebar,
} from "@epicbagel/saas-kit/primitives/app-sidebar";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@epicbagel/saas-kit/primitives/card";
import { FormField } from "@epicbagel/saas-kit/primitives/field";
import { Icon } from "@epicbagel/saas-kit/primitives/icon";
import { Input } from "@epicbagel/saas-kit/primitives/input";
import { Loading } from "@epicbagel/saas-kit/primitives/loading";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { TooltipProvider } from "@epicbagel/saas-kit/primitives/tooltip";
import { gql, post, useLoad } from "./api";
import { CompanyLogo } from "@recruiteros/recruit-ui/recruit/company-logo";
import { config } from "./config";
import { KithApps, type KithAddresses } from "./KithApps";
import { ActivityPage } from "./pages/activity/Activity";
import { CallsPage } from "./pages/calls/Calls";
import { ClientPage } from "./pages/clients/Client";
import { ClientsPage } from "./pages/clients/Clients";
import { PitchEditPage } from "./pages/clients/PitchEdit";
import { HAS_CLIENTS, JobsPage } from "./pages/Jobs";
import { LeadsPage } from "./pages/leads/Leads";
import { JobPage } from "./pages/Job";
import { PlacementsPage } from "./pages/placements/Placements";
import { RolodexPage } from "./pages/rolodex/Rolodex";
import { RulesPage } from "./pages/rules/Rules";
import { SetupPage } from "./pages/Setup";
import { ToContactPage } from "./pages/toContact/ToContact";
import { BuildInClaude, SignsInWithKith, useStartInClaude, VanillaTag } from "./StartInClaude";
import { HeldBack } from "./HeldBack";
import { StarterUpdate } from "./StarterUpdate";

/**
 * Every screen and its address. One with a label and an icon is in the menu, lit for every address under its own.
 * `show: false` leaves a screen out altogether: the Clients screens are for an agency with the "clients" module (kith.config.json).
 */
const ALL_SCREENS: { path: string; page: ComponentType; label?: string; icon?: LucideIcon; show?: boolean; /** Which of the menu's groups it is in (`GROUPS`): the first when left out. */ group?: "agents" | "tools" }[] = [
  { path: "/jobs", page: JobsPage, label: "Jobs", icon: Briefcase },
  { path: "/jobs/:jobId/:tab?", page: JobPage }, // tab: review (when left out), calls, screen, present, placements, board, docs or audit
  { path: "/placements", page: PlacementsPage, label: "Placements", icon: Handshake },
  { path: "/candidates", page: RolodexPage, label: "Rolodex", icon: ContactRound },
  { path: "/clients", page: ClientsPage, label: "Clients", icon: Building2, show: HAS_CLIENTS },
  { path: "/clients/pitches/:pitchId/edit", page: PitchEditPage, show: HAS_CLIENTS },
  { path: "/clients/:companyId/:tab?", page: ClientPage, show: HAS_CLIENTS }, // tab: overview (when left out), contacts, jobs or pitches
  { path: "/leads", page: LeadsPage, label: "Leads", icon: Target, show: HAS_CLIENTS }, // ?lead=<id> opens one
  { path: "/to-contact", page: ToContactPage, label: "To contact", icon: ListTodo },
  { path: "/to-contact/:tab", page: ToContactPage }, // tab: clients (candidates when left out)
  { path: "/activity", page: ActivityPage, label: "Activity", icon: Activity },
  { path: "/calls", page: CallsPage, label: "Calls", icon: PhoneCall, group: "tools" },
  { path: "/rules", page: RulesPage, label: "Rules", icon: BookOpenCheck, group: "tools" },
];
/**
 * The menu's groups, in order. A group with no screen in it is left out, so "Agents" appears with its first screen.
 * Agents is for what an agent leaves for a person to read and answer: see "Agents" in AGENTS.md.
 */
const GROUPS = [{ id: undefined, label: "Recruitment" }, { id: "agents", label: "Agents" }, { id: "tools", label: "Tools" }] as const;
const SCREENS = ALL_SCREENS.filter(screen => screen.show !== false);

interface Person { name: string; email: string }
/** What GET /api/session says. `user` is there only when someone has signed in with Kith. */
interface Session extends KithAddresses { signedIn: boolean; mode: "oauth" | "key"; needsPassword: boolean; hasKey: boolean; user?: Person }

const signOut = () => post("/api/logout", {}).catch(() => null);

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [keyRefused, setKeyRefused] = useState(false);
  const [notMember, setNotMember] = useState(false);
  const readSession = useCallback(async () => {
    try {
      const response = await fetch("/api/session");
      if (!response.ok) {
        const failure = await response.json();
        throw new Error(failure.errors?.[0]?.message || "Could not open this desk.");
      }
      setSession(await response.json());
      setSessionError(null);
      setKeyRefused(false);
      setNotMember(false);
    } catch (error) {
      setSessionError(error instanceof Error ? error.message : "Could not open this desk.");
    }
  }, []);

  useEffect(() => {
    void readSession();
    // api.ts sends this when the server says the session or the key is no good, or the person is not in the workspace.
    const changed = (event: Event) => {
      const code = (event as CustomEvent).detail;
      if (code === "APP_KEY_REFUSED") setKeyRefused(true);
      else if (code === "APP_NOT_A_MEMBER") setNotMember(true);
      else void readSession();
    };
    window.addEventListener("app:session", changed);
    return () => window.removeEventListener("app:session", changed);
  }, [readSession]);

  if (sessionError) return (
    <div className="mx-auto max-w-md p-4">
      <Alert><AlertDescription>{sessionError}</AlertDescription></Alert>
      <Button onClick={readSession}>Try again</Button>
    </div>
  );
  if (!session) return <Loading />;
  if (session.mode === "oauth") {
    // Sign in with Kith: no key and no password. Each person signs in as themselves.
    if (!session.signedIn) return <SignInWithKith />;
    if (notMember) return <NotAMember person={session.user} onTryAgain={readSession} onSignedOut={readSession} />;
    return <Frame person={session.user} kith={{ kithLaunchpad: session.kithLaunchpad, kithSourcing: session.kithSourcing, kithAts: session.kithAts }} canSignOut onSignedOut={readSession} />;
  }
  if (!session.hasKey || keyRefused) return <SetupPage refused={keyRefused} onCheckAgain={readSession} />;
  if (!session.signedIn) return <SignIn onSignedIn={readSession} />;
  return <Frame canSignOut={session.needsPassword} onSignedOut={readSession} />;
}

/** The signed-out screen under Sign in with Kith: one link, which leaves for Kith and comes back signed in. */
function SignInWithKith() {
  const { pathname, search } = useLocation();
  const failed = new URLSearchParams(search).get("signin") === "failed";
  // Come back to the screen they asked for. The server checks it is a path on this app.
  const start = pathname === "/" ? "/api/auth/login" : `/api/auth/login?return=${encodeURIComponent(pathname + search)}`;
  return (
    <div className="flex min-h-dvh items-center justify-center bg-muted/40 p-4">
      <Card width="full" className="max-w-sm">
        <CardHeader>
          <CardTitle>{config.brand.name}</CardTitle>
          <CardDescription>Sign in with your Kith account to open your jobs and candidates.</CardDescription>
        </CardHeader>
        <CardContent>
          <Stack gap="md">
            {failed ? <Alert variant="destructive"><AlertDescription>Sign-in did not finish. Try again.</AlertDescription></Alert> : null}
            {/* A link, not a form: the page rules only let a form post to this app, and this leaves for Kith. */}
            <Button asChild width="full"><Anchor href={start}>Sign in with Kith</Anchor></Button>
          </Stack>
        </CardContent>
      </Card>
    </div>
  );
}

/** Signed in with Kith, but Kith ATS says this person is not in the workspace the app is for. */
function NotAMember({ person, onTryAgain, onSignedOut }: { person?: Person; onTryAgain: () => void; onSignedOut: () => void }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-muted/40 p-4">
      <Card width="full" className="max-w-sm">
        <CardHeader>
          <CardTitle>{config.brand.name}</CardTitle>
          <CardDescription>
            You're signed in{person?.email ? ` as ${person.email}` : ""}, but you're not in this workspace. Ask an admin to invite you.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Stack gap="sm">
            <Button width="full" onClick={onTryAgain}>I have been invited: try again</Button>
            <Button width="full" variant="outline" onClick={() => void signOut().then(onSignedOut)}>Sign out</Button>
          </Stack>
        </CardContent>
      </Card>
    </div>
  );
}

function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await post("/api/login", { password });
      onSignedIn();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not sign in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-muted/40 p-4">
      <Card width="full" className="max-w-sm">
        <CardHeader>
          <CardTitle>{config.brand.name}</CardTitle>
          <CardDescription>Type the password to open your jobs and candidates.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit}>
            <Stack gap="md">
              <FormField label="Password" htmlFor="password">
                <Input id="password" type="password" autoComplete="current-password" autoFocus required value={password} onChange={event => setPassword(event.target.value)} />
              </FormField>
              {error ? <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert> : null}
              <Button type="submit" width="full" disabled={busy || !password}>{busy ? "Signing in…" : "Sign in"}</Button>
            </Stack>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

const WORKSPACE = `query Workspace { viewer { workspace { name } alertCounts { unmatchedCalls } } }`;

/**
 * `person` is who signed in with Kith. With a password there is nobody to name, and Sign out is in the menu.
 * `kith` is where Kith's other apps are, for someone signed in with Kith: the menu's name becomes the way between them (src/KithApps.tsx).
 */
function Frame({ person, kith, canSignOut, onSignedOut }: { person?: Person; kith?: KithAddresses; canSignOut: boolean; onSignedOut: () => void }) {
  const { pathname } = useLocation();
  const workspace = useLoad(() => gql<{ viewer: { workspace: { name: string } | null; alertCounts: { unmatchedCalls: number } | null } }>(WORKSPACE), []);
  const name = workspace.data?.viewer.workspace?.name ?? config.brand.name;
  // On each move to another screen: back to the top, and the menu's count of calls waiting to be matched read again.
  useEffect(() => { window.scrollTo(0, 0); void workspace.reload(); }, [pathname]);

  return (
    <TooltipProvider>
      {/* The "Vanilla" tag, the menu's "Build with Claude Code" and these providers belong to src/StartInClaude.tsx. */}
      <SignsInWithKith.Provider value={!!person}>
      <BuildInClaude>
      <AppLayout
        sidebar={<Menu name={name} kith={kith} callsWaiting={workspace.data?.viewer.alertCounts?.unmatchedCalls ?? 0} person={person} canSignOut={canSignOut && !person} onSignedOut={onSignedOut} />}
        sidebarStorageKey="ats-sidebar"
        mobileBrand={<Stack direction="horizontal" gap="sm" align="center" minWidth="zero"><Text weight="semibold" truncate>{name}</Text><VanillaTag /></Stack>}
        breadcrumbs={<VanillaTag />}
        headerActions={person ? (
          <>
            <Text size="sm" tone="muted" truncate responsiveVisibility="desktop">{person.name}</Text>
            <Button variant="outline" size="sm" onClick={() => void signOut().then(onSignedOut)}><LogOut />Sign out</Button>
          </>
        ) : undefined}
        // The thin notice that a newer starter is out (src/StarterUpdate.tsx). Nothing, while there is none.
        // Above it, the line that says the app is waiting for Kith ATS (src/HeldBack.tsx). Nothing, the rest of the time.
        subHeader={<><HeldBack /><StarterUpdate /></>}
        contentWidth="full"
      >
        <Routes>
          {SCREENS.map(screen => <Route key={screen.path} path={screen.path} element={<screen.page />} />)}
          <Route path="*" element={<Navigate to={SCREENS[0].path} replace />} />
        </Routes>
      </AppLayout>
      </BuildInClaude>
      </SignsInWithKith.Provider>
    </TooltipProvider>
  );
}

/** The menu: a column at the side on a desktop, which folds down to its icons, and a sheet behind the top-left button on a phone. */
function Menu({ name, kith, callsWaiting, person, canSignOut, onSignedOut }: { name: string; kith?: KithAddresses; /** Calls waiting to be matched to someone: the number beside "Calls". */ callsWaiting: number; person?: Person; canSignOut: boolean; onSignedOut: () => void }) {
  const { pathname } = useLocation();
  const { isMobile, setOpenMobile } = useSidebar();
  const startInClaude = useStartInClaude(); // the call-out while vanilla, the "Keep building" dialog after. Always in the menu.
  return (
    <Sidebar collapsible="icon" mobileLabel="Menu">
      <SidebarHeader border="bottom" minHeight="header" padding="wide" justify="center">
        {/* The app's name and logo (kith.config.json's brand.logoUrl, or the name's initial). Folded, the logo alone.
            Signed in with Kith, the name is also the way to Kith's other apps and back (src/KithApps.tsx). */}
        <SidebarBrand
          expanded={
            <KithApps name={name} addresses={kith}>
              <Stack direction="horizontal" gap="sm" align="center" minWidth="zero">
                <CompanyLogo name={name} logoUrl={config.brand.logoUrl} size="xs" monochrome={false} alt="" />
                <Text weight="semibold" truncate>{name}</Text>
              </Stack>
            </KithApps>
          }
          collapsed={<CompanyLogo name={name} logoUrl={config.brand.logoUrl} size="xs" monochrome={false} alt="" />}
        />
      </SidebarHeader>
      <SidebarContent>
        {GROUPS.map(({ id, label }) => ({ id, label, screens: SCREENS.filter(screen => screen.label && screen.group === id) }))
          .filter(group => group.screens.length || group.id === "tools") // Tools always holds "Build with Claude Code"
          .map(({ id, label, screens }, index) => (
            <SidebarGroup key={label} separated={index > 0}>
              <SidebarGroupLabel>{label}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {screens.map(screen => (
                    <SidebarMenuItem key={screen.path}>
                      <SidebarMenuButton asChild isActive={pathname.startsWith(screen.path)} tooltip={screen.label}>
                        <NavLink to={screen.path} onClick={() => setOpenMobile(false)}>
                          {screen.icon ? <Icon icon={screen.icon} size="lg" /> : null}
                          <span>{screen.label}</span>
                        </NavLink>
                      </SidebarMenuButton>
                      {screen.path === "/calls" && callsWaiting ? <SidebarMenuBadge>{callsWaiting}</SidebarMenuBadge> : null}
                    </SidebarMenuItem>
                  ))}
                  {id === "tools" ? (
                    <SidebarMenuItem>
                      <SidebarMenuButton tooltip="Build with Claude Code" onClick={() => { setOpenMobile(false); startInClaude(); }}><Icon icon={Hammer} size="lg" /><span>Build with Claude Code</span></SidebarMenuButton>
                    </SidebarMenuItem>
                  ) : null}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
      </SidebarContent>
      {/* The foot holds who is signed in (on a phone), Sign out (with a password) and the control that folds the menu (on a desktop). */}
      {!isMobile || person || canSignOut ? <SidebarSeparator /> : null}
      <SidebarFooter>
        {person && isMobile ? (
          // Who is signed in with Kith. On a phone the header has room for Sign out only, so the name is here.
          <Stack gap="none" minWidth="zero">
            <Text size="sm" truncate>{person.name}</Text>
            {person.email && person.email !== person.name ? <Text size="xs" tone="muted" truncate>{person.email}</Text> : null}
          </Stack>
        ) : null}
        <SidebarFooterActions>
          <SidebarMenu>
            {canSignOut ? (
              <SidebarMenuItem>
                <SidebarMenuButton tooltip="Sign out" onClick={() => void signOut().then(onSignedOut)}><Icon icon={LogOut} size="lg" /><span>Sign out</span></SidebarMenuButton>
              </SidebarMenuItem>
            ) : null}
          </SidebarMenu>
          <SidebarTrigger visibility="desktop" />
        </SidebarFooterActions>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
