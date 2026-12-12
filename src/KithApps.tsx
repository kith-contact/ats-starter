// The way between Kith's apps, behind this app's name at the top of the menu:
// Launchpad, Kith Sourcing, Kith ATS, and this app, ticked. Kith ATS has the
// same menu behind its logo, with "Your ATS" in it once the app is live, so
// this is the way back.
//
// It is there only when people sign in with Kith: one sign-in opens all of
// them. With a key and a password, whoever is at the desk may have no Kith
// account, so the name stays plain and nothing here is drawn.
//
// The addresses come from the server (GET /api/session): never write one here.
// The names and the line under each are Kith's own, word for word, so the menu
// reads the same in every app and only the tick moves. The menu itself is the
// kit's `ProductSwitcher`.
import type { ReactNode } from "react";
import { ProductSwitcher, type ProductSwitcherItem } from "@epicbagel/saas-kit/primitives/product-switcher";

/** Where Kith's apps are, as GET /api/session tells someone signed in. One the server does not name is left out. */
export interface KithAddresses { kithLaunchpad?: string; kithSourcing?: string; kithAts?: string }

/** The menu's items, in Kith's order: the launchpad, Kith Sourcing, Kith ATS, then this app, set apart and ticked. */
export function kithApps({ kithLaunchpad, kithSourcing, kithAts }: KithAddresses): ProductSwitcherItem[] {
  return [
    ...(kithLaunchpad ? [{ key: "launchpad", name: "Launchpad", description: "Your agents, plays and settings.", href: kithLaunchpad }] : []),
    ...(kithSourcing ? [{ key: "sourcing", name: "Kith Sourcing", description: "Brief in, shortlist out.", href: kithSourcing }] : []),
    ...(kithAts ? [{ key: "ats", name: "Kith ATS", description: "Jobs, people, calls.", href: kithAts }] : []),
    { key: "own", name: "Your ATS", description: window.location.host, href: "/", current: true, separated: true },
  ];
}

interface KithAppsProps {
  /** This app's name, for the button's accessible name. */
  name: string;
  /** Left out (a key and a password), the lock-up is drawn as it is, with no menu. */
  addresses?: KithAddresses;
  /** The app's lock-up: its logo and name. It becomes the menu's button. */
  children: ReactNode;
}
export function KithApps({ name, addresses, children }: KithAppsProps) {
  const items = addresses ? kithApps(addresses) : [];
  if (items.length < 2) return <>{children}</>; // nowhere else to go
  return <ProductSwitcher label={`${name}. Switch app`} heading="Switch to" items={items}>{children}</ProductSwitcher>;
}
