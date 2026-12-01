import "@fontsource/manrope/latin-500.css";
import "@fontsource/manrope/latin-600.css";
import "@fontsource/manrope/latin-700.css";
import "@fontsource/manrope/latin-800.css";
import "@fontsource/lexend-deca/latin-400.css";
import "@fontsource/lexend-deca/latin-500.css";
import "@fontsource/lexend-deca/latin-600.css";
import "@fontsource/lexend-exa/latin-400.css";
import "@fontsource/lexend-exa/latin-700.css";
import "@fontsource/libre-baskerville/latin-400.css";
import "@fontsource/libre-baskerville/latin-700.css";
import "@fontsource/libre-baskerville/latin-400-italic.css";
import "./globals.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "@/components/App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
