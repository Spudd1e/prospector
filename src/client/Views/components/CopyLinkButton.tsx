import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Button } from "@/client/components/ui/button";

const LABELS = { idle: "Copy link", copied: "Copied", failed: "Copy failed" };

// Copies this page's address, to paste into another Nugget as a link to this one.
export function CopyLinkButton() {
  const [state, setState] = useState<keyof typeof LABELS>("idle");
  // The router's path: with an in-memory router the address bar doesn't hold it.
  const { pathname } = useLocation();

  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 2000);
    return () => clearTimeout(timer);
  }, [state]);

  const copy = async () => {
    try {
      // Unavailable outside a secure context (https or localhost), which throws here too.
      await navigator.clipboard.writeText(window.location.origin + pathname);
      setState("copied");
    } catch {
      setState("failed");
    }
  };

  return (
    <Button type="button" variant="outline" size="sm" aria-live="polite" onClick={copy}>
      {LABELS[state]}
    </Button>
  );
}
