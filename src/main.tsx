import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { AccentTheme } from "@epicbagel/saas-kit/primitives/accent-theme";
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
