// Reads kith.config.json: who the app is for, what it does, its name and
// colour, its own words for the pipeline stages, where its code lives and
// whether it is still the starting version. server.mjs and
// vite.config.ts both read it through here, so the server and the pages agree.
//
// Nothing in that file can stop the app. A missing file, a file that is not
// JSON, or a value of the wrong kind reads as the default for that value.
import { readFileSync } from "node:fs";

export const MODULES = ["hiring", "sourcing", "clients", "gtm"];

export const DEFAULT_CONFIG = {
  version: 1,
  mode: "agency",
  modules: ["hiring", "clients"],
  brand: { name: "My ATS", colour: null, logoUrl: null },
  companyLogoLookup: false,
  stages: {},
  repo: null,
  vanilla: true,
};

const words = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/** "#1a2b3c" from "#1A2B3C" or "#abc". Anything else is no colour. */
function hex(value) {
  const colour = words(value, 9).toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(colour)) return colour;
  if (/^#[0-9a-f]{3}$/.test(colour)) return `#${[...colour.slice(1)].map(digit => digit + digit).join("")}`;
  return null;
}

/** A picture this app's page rules allow: one of its own files, or an https address. */
function picture(value) {
  const url = words(value, 500);
  return /^https:\/\/[^\s"'<>]+$/.test(url) || /^\/(?!\/)[^\s"'<>\\]*$/.test(url) ? url : null;
}

/** "owner/name" from "owner/name" or the repository's GitHub address. Anything else is no repository. */
function repository(value) {
  const [, owner, name] = /^(?:https:\/\/github\.com\/)?([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?\/?$/.exec(words(value, 200)) || [];
  return owner && name && !/^\.+$/.test(name) ? `${owner}/${name}` : null;
}

/** Turns whatever the file held into a config with every field present and of the right kind. */
export function checkConfig(value) {
  const file = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const brand = file.brand && typeof file.brand === "object" ? file.brand : {};
  const modules = Array.isArray(file.modules) ? MODULES.filter(module => file.modules.includes(module)) : [];
  const stages = {};
  if (file.stages && typeof file.stages === "object" && !Array.isArray(file.stages)) {
    for (const [id, label] of Object.entries(file.stages)) {
      // The ids are Kith ATS's own (SOURCED, HIRED, …). One the app does not know is never looked up.
      if (/^[A-Z_]{1,40}$/.test(id) && words(label, 40)) stages[id] = words(label, 40);
    }
  }
  return {
    version: 1,
    mode: file.mode === "in-house" ? "in-house" : file.mode === "agency" ? "agency" : DEFAULT_CONFIG.mode,
    modules: modules.length ? modules : [...DEFAULT_CONFIG.modules],
    brand: { name: words(brand.name, 60) || DEFAULT_CONFIG.brand.name, colour: hex(brand.colour), logoUrl: picture(brand.logoUrl) },
    companyLogoLookup: file.companyLogoLookup === true,
    stages,
    repo: repository(file.repo),
    // Only `false` says the app has been made its own. A missing or odd value leaves the starting call-out up.
    vanilla: file.vanilla !== false,
  };
}

/** The config in kith.config.json beside this file, or the defaults if it cannot be read. */
export function loadConfig(file = new URL("./kith.config.json", import.meta.url)) {
  try {
    return checkConfig(JSON.parse(readFileSync(file, "utf8")));
  } catch {
    return checkConfig(null);
  }
}
