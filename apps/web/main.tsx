import "@fontsource/manrope/latin-800.css";
import "@fontsource/lexend-deca/latin-400.css";
import "./globals.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "@/components/App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
