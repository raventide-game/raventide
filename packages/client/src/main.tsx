import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { musicPlayer } from "./audio/musicPlayer";
import "./styles.css";

const rootEl = document.getElementById("root");
if (!rootEl) {
  throw new Error("Root element #root not found");
}

musicPlayer.listen(window);

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>
);
