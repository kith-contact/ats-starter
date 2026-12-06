// The types for config.mjs, which is plain JavaScript so server.mjs can read it with no build.

/** What the app does. Each one switches on the screens and loads that belong to it. */
export type Module = "hiring" | "sourcing" | "clients" | "gtm";

/** kith.config.json, once read and checked. */
export interface KithConfig {
  version: 1;
  /** "agency": you fill jobs for client companies. "in-house": you hire for your own company. */
  mode: "agency" | "in-house";
  modules: Module[];
  brand: {
    /** The app's name: the browser tab, the sign-in screen, and the header until the workspace's name has loaded. */
    name: string;
    /** The accent colour as six-digit hex ("#1a2b3c"), or null for the kit's own. */
    colour: string | null;
    /** A logo for the menu's header: an https address or a file of this app's ("/logo.svg"), or null. */
    logoUrl: string | null;
  };
  /** Allow ReplyNodes and Google to look up missing logos from a recorded client website. */
  companyLogoLookup: boolean;
  /** This app's own word for a stage, by the stage's id in Kith ATS: { "SHORTLISTED": "Put forward" }. */
  stages: { [stageId: string]: string | undefined };
  /** The GitHub repository this app's code lives in, as "owner/name", or null when the app has not been told. Kith's builder writes it. Never a secret. */
  repo: string | null;
  /**
   * True while the app is still the starting version, which keeps the "make it yours in Claude Code"
   * call-out and the "Vanilla" tag up (src/StartInClaude.tsx). Set it to false after the first real change.
   */
  vanilla: boolean;
}

export const MODULES: Module[];
export const DEFAULT_CONFIG: KithConfig;
export function checkConfig(value: unknown): KithConfig;
export function loadConfig(file?: string | URL): KithConfig;
