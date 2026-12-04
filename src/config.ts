// What kith.config.json (at the top of the project) says about this app: who
// it is for, what it does, its name and colour, and its words for the stages.
// vite.config.ts reads and checks the file, so a missing or broken one arrives
// here as the defaults. Change the file, not this.
import raw from "virtual:kith-config";
import type { KithConfig, Module } from "../config.mjs";

export type { KithConfig, Module };

export const config: KithConfig = raw;

/** True when this app does `module`: "hiring", "sourcing", "clients" or "gtm". A screen for one checks it first. */
export const hasModule = (module: Module) => config.modules.includes(module);
