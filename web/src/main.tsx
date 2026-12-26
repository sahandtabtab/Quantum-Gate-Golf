import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "@fontsource/cmu-serif/latin.css";
import "@fontsource/cmu-serif/latin-italic.css";
import "@fontsource/cmu-serif/greek.css";
import "./styles.css";
import "./lobby.css";
import mathStyles from "katex/dist/katex.min.css?inline";
import { installMathStyles } from "./Tex";

installMathStyles(mathStyles);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
