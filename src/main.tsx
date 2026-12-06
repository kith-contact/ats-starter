import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { AccentTheme } from "@epicbagel/saas-kit/primitives/accent-theme";
// The typefaces the Kith palette names (`data-theme="kith"` in index.html): Schibsted Grotesk, and JetBrains Mono for small labels.
// Built into this app, so nothing is fetched from another site. To change the face, swap these lines and set `--font-sans` in src/styles.css.
import "@fontsource-variable/schibsted-grotesk";
import "@fontsource-variable/jetbrains-mono";
import "./styles.css";
import { App } from "./App";
import { config } from "./config";

// `brand.colour` in kith.config.json becomes the app's accent (buttons, links, focus rings), over the Kith palette's blue. With none set, the blue stays.
const accent = config.brand.colour ? { light: config.brand.colour, dark: config.brand.colour } : null;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <AccentTheme colours={accent} scope="document">
        <App />
      </AccentTheme>
    </BrowserRouter>
  </StrictMode>,
);
