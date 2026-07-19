import { useEffect } from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Toaster } from "sonner";
import Home from "@/pages/Home";
import { APP } from "@/constants/testIds";

function App() {
  useEffect(() => {
    document.title = "NarrativeForge — Agentic Content Pipeline";
  }, []);

  return (
    <div className="App nf-grain" data-testid={APP.root}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Home />} />
        </Routes>
      </BrowserRouter>
      <Toaster
        theme="dark"
        position="bottom-right"
        toastOptions={{
          style: {
            background: "#000",
            border: "1px solid #27272A",
            color: "#fff",
            fontFamily: "IBM Plex Mono, monospace",
            fontSize: "12px",
            borderRadius: "2px",
          },
        }}
      />
    </div>
  );
}

export default App;
