// The frame every screen sits in, and the two gates in front of it:
// the set-up screen (no API key yet) and the sign-in screen (the password).
//
// To add a screen: write src/pages/YourScreen.tsx, then add it to SCREENS below.
import { useCallback, useEffect, useState, type ComponentType, type FormEvent } from "react";
import { Navigate, NavLink, Route, Routes, useLocation } from "react-router";
import { Briefcase, LogOut, type LucideIcon } from "lucide-react";
import { AppLayout } from "@epicbagel/saas-kit/primitives/app-layout";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarHeader,
  SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar,
} from "@epicbagel/saas-kit/primitives/app-sidebar";
import { Alert, AlertDescription } from "@epicbagel/saas-kit/primitives/alert";
import { Button } from "@epicbagel/saas-kit/primitives/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@epicbagel/saas-kit/primitives/card";
import { FormField } from "@epicbagel/saas-kit/primitives/field";
import { Input } from "@epicbagel/saas-kit/primitives/input";
import { Loading } from "@epicbagel/saas-kit/primitives/loading";
import { Stack } from "@epicbagel/saas-kit/primitives/stack";
import { Text } from "@epicbagel/saas-kit/primitives/text";
import { TooltipProvider } from "@epicbagel/saas-kit/primitives/tooltip";
import { gql, post, useLoad } from "./api";
import { JobsPage } from "./pages/Jobs";
import { JobPage } from "./pages/Job";
import { SetupPage } from "./pages/Setup";

/** Every screen and its address. One with a label and an icon is in the menu, lit for every address under its own. */
const SCREENS: { path: string; page: ComponentType; label?: string; icon?: LucideIcon }[] = [
  { path: "/jobs", page: JobsPage, label: "Jobs", icon: Briefcase },
  { path: "/jobs/:jobId", page: JobPage },
];

interface Session { signedIn: boolean; needsPassword: boolean; hasKey: boolean }

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [keyRefused, setKeyRefused] = useState(false);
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
    } catch (error) {
      setSessionError(error instanceof Error ? error.message : "Could not open this desk.");
    }
  }, []);

  useEffect(() => {
    void readSession();
    // api.ts sends this when the server says the session or the key is no good.
    const changed = (event: Event) => ((event as CustomEvent).detail === "APP_KEY_REFUSED" ? setKeyRefused(true) : void readSession());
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
  if (!session.hasKey || keyRefused) return <SetupPage refused={keyRefused} onCheckAgain={readSession} />;
  if (!session.signedIn) return <SignIn onSignedIn={readSession} />;
  return <Frame canSignOut={session.needsPassword} onSignedOut={readSession} />;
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
          <CardTitle>My ATS</CardTitle>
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

function Frame({ canSignOut, onSignedOut }: { canSignOut: boolean; onSignedOut: () => void }) {
  const { pathname } = useLocation();
  const workspace = useLoad(() => gql<{ viewer: { workspace: { name: string } | null } }>(WORKSPACE), []);
  const name = workspace.data?.viewer.workspace?.name ?? "My ATS";
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  return (
    <TooltipProvider>
      <AppLayout
        sidebar={<Menu name={name} canSignOut={canSignOut} onSignedOut={onSignedOut} />}
        sidebarStorageKey="ats-sidebar"
        mobileBrand={<Text weight="semibold">{name}</Text>}
        breadcrumbs={<Text tone="muted" size="sm">{name}</Text>}
        contentWidth="full"
      >
        <Routes>
          {SCREENS.map(screen => <Route key={screen.path} path={screen.path} element={<screen.page />} />)}
          <Route path="*" element={<Navigate to={SCREENS[0].path} replace />} />
        </Routes>
      </AppLayout>
    </TooltipProvider>
  );
}

/** The menu: a column at the side on a desktop, a sheet behind the top-left button on a phone. */
function Menu({ name, canSignOut, onSignedOut }: { name: string; canSignOut: boolean; onSignedOut: () => void }) {
  const { pathname } = useLocation();
  const { setOpenMobile } = useSidebar();
  const signOut = async () => {
    await post("/api/logout", {}).catch(() => null);
    onSignedOut();
  };
  return (
    <Sidebar collapsible="offcanvas" mobileLabel="Menu">
      <SidebarHeader border="bottom" minHeight="header">
        <Text weight="semibold" truncate>{name}</Text>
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
      {canSignOut ? (
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton onClick={signOut}><LogOut /><span>Sign out</span></SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      ) : null}
    </Sidebar>
  );
}
