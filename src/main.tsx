import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { AccentTheme } from "@epicbagel/saas-kit/primitives/accent-theme";
// The typeface, as Kith ATS's own app loads it: Space Grotesk in its three weights, built into this app (nothing is fetched from another site).
// To change the face, swap these lines and the name in src/styles.css.
import "@fontsource/space-grotesk/400.css";
import "@fontsource/space-grotesk/500.css";
import "@fontsource/space-grotesk/600.css";
import "./styles.css";
import { App } from "./App";
import { config } from "./config";

// `brand.colour` in kith.config.json becomes the app's accent (buttons, links, focus rings). With none set, the kit's own stays.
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
