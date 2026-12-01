import "@fontsource-variable/inter/opsz.css";
import "@fontsource-variable/source-serif-4/opsz.css";
import "@fontsource-variable/source-serif-4/opsz-italic.css";
import "./globals.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "@/components/App";
import { loadAppearance } from "@/lib/theme";

loadAppearance();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
