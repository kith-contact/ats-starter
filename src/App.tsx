// The frame every screen sits in, and the gates in front of it. Which gates
// depends on how the server is set up (it says, in GET /api/session):
//   key mode     the set-up screen (no API key yet), then the password
//   OAuth mode   "Sign in with Kith", then "you're not in this workspace" if Kith ATS says so
//
// To add a screen: write src/pages/YourScreen.tsx, then add it to SCREENS below.
import { useCallback, useEffect, useState, type ComponentType, type FormEvent } from "react";
import { Navigate, NavLink, Route, Routes, useLocation } from "react-router";
import { Briefcase, Hammer, LogOut, type LucideIcon } from "lucide-react";
import { Anchor } from "@epicbagel/saas-kit/primitives/anchor";
import { AppLayout } from "@epicbagel/saas-kit/primitives/app-layout";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarHeader,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar,
} from "@epicbagel/saas-kit/primitives/app-sidebar";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { BrandMark } from "@epicbagel/saas-kit/primitives/brand-mark";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@epicbagel/saas-kit/primitives/card";
import { FormField } from "@epicbagel/saas-kit/primitives/field";
import { Input } from "@epicbagel/saas-kit/primitives/input";
import { Loading } from "@epicbagel/saas-kit/primitives/loading";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { TooltipProvider } from "@epicbagel/saas-kit/primitives/tooltip";
import { gql, post, useLoad } from "./api";
import { config } from "./config";
import { JobsPage } from "./pages/Jobs";
import { JobPage } from "./pages/Job";
import { SetupPage } from "./pages/Setup";
import { SignsInWithKith, useStartInClaude, VanillaTag } from "./StartInClaude";

/** Every screen and its address. One with a label and an icon is in the menu, lit for every address under its own. */
const SCREENS: { path: string; page: ComponentType; label?: string; icon?: LucideIcon }[] = [
  { path: "/jobs", page: JobsPage, label: "Jobs", icon: Briefcase },
  { path: "/jobs/:jobId", page: JobPage },
];

interface Person { name: string; email: string }
/** What GET /api/session says. `user` is there only when someone has signed in with Kith. */
interface Session { signedIn: boolean; mode: "oauth" | "key"; needsPassword: boolean; hasKey: boolean; user?: Person }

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
    return <Frame person={session.user} canSignOut onSignedOut={readSession} />;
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

const WORKSPACE = `query Workspace { viewer { workspace { name } } }`;

/** `person` is who signed in with Kith. With a password there is nobody to name, and Sign out is in the menu. */
function Frame({ person, canSignOut, onSignedOut }: { person?: Person; canSignOut: boolean; onSignedOut: () => void }) {
  const { pathname } = useLocation();
  const workspace = useLoad(() => gql<{ viewer: { workspace: { name: string } | null } }>(WORKSPACE), []);
  const name = workspace.data?.viewer.workspace?.name ?? config.brand.name;
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  return (
    <TooltipProvider>
      {/* The "Vanilla" tag, the menu's "Build with Claude Code" and this provider belong to src/StartInClaude.tsx. */}
      <SignsInWithKith.Provider value={!!person}>
      <AppLayout
        sidebar={<Menu name={name} person={person} canSignOut={canSignOut && !person} onSignedOut={onSignedOut} />}
        sidebarStorageKey="ats-sidebar"
        mobileBrand={<Stack direction="horizontal" gap="sm" align="center" minWidth="zero"><Text weight="semibold" truncate>{name}</Text><VanillaTag /></Stack>}
        breadcrumbs={<Stack direction="horizontal" gap="sm" align="center"><Text tone="muted" size="sm">{name}</Text><VanillaTag /></Stack>}
        headerActions={person ? (
          <>
            <Text size="sm" tone="muted" truncate responsiveVisibility="desktop">{person.name}</Text>
            <Button variant="outline" size="sm" onClick={() => void signOut().then(onSignedOut)}><LogOut />Sign out</Button>
          </>
        ) : undefined}
        contentWidth="full"
      >
        <Routes>
          {SCREENS.map(screen => <Route key={screen.path} path={screen.path} element={<screen.page />} />)}
          <Route path="*" element={<Navigate to={SCREENS[0].path} replace />} />
        </Routes>
      </AppLayout>
      </SignsInWithKith.Provider>
    </TooltipProvider>
  );
}

/** The menu: a column at the side on a desktop, a sheet behind the top-left button on a phone. */
function Menu({ name, person, canSignOut, onSignedOut }: { name: string; person?: Person; canSignOut: boolean; onSignedOut: () => void }) {
  const { pathname } = useLocation();
  const { setOpenMobile } = useSidebar();
  const startInClaude = useStartInClaude(); // null once kith.config.json says the app is no longer vanilla
  return (
    <Sidebar collapsible="offcanvas" mobileLabel="Menu">
      <SidebarHeader border="bottom" minHeight="header">
        <Stack direction="horizontal" gap="sm" align="center" minWidth="zero">
          {config.brand.logoUrl ? <BrandMark src={config.brand.logoUrl} alt="" size="sm" /> : null}
          <Text weight="semibold" truncate>{name}</Text>
        </Stack>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {SCREENS.filter(screen => screen.label).map(screen => (
                <SidebarMenuItem key={screen.path}>
                  <SidebarMenuButton asChild isActive={pathname.startsWith(screen.path)}>
                    <NavLink to={screen.path} onClick={() => setOpenMobile(false)}>
                      {screen.icon ? <screen.icon /> : null}
                      <span>{screen.label}</span>
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      {startInClaude || person || canSignOut ? (
        <SidebarFooter>
          {startInClaude || canSignOut ? (
            <SidebarMenu>
              {startInClaude ? (
                <SidebarMenuItem>
                  <SidebarMenuButton onClick={() => { startInClaude(); setOpenMobile(false); }}><Hammer /><span>Build with Claude Code</span></SidebarMenuButton>
                </SidebarMenuItem>
              ) : null}
              {canSignOut ? (
                <SidebarMenuItem>
                  <SidebarMenuButton onClick={() => void signOut().then(onSignedOut)}><LogOut /><span>Sign out</span></SidebarMenuButton>
                </SidebarMenuItem>
              ) : null}
            </SidebarMenu>
          ) : null}
          {person ? (
            // Who is signed in with Kith. On a phone the header has room for Sign out only, so the name is here.
            <Stack gap="none" minWidth="zero">
              <Text size="sm" truncate>{person.name}</Text>
              {person.email && person.email !== person.name ? <Text size="xs" tone="muted" truncate>{person.email}</Text> : null}
            </Stack>
          ) : null}
        </SidebarFooter>
      ) : null}
    </Sidebar>
  );
}
