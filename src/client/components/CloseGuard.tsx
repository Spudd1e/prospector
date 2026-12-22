import { useEffect, useState } from "react";
import { Button } from "@/client/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/client/components/ui/dialog";
import { checkBeforeClose, type CloseCheck } from "@/client/lib/unsavedWork";

// "asked": the page has the request. "close" and "stay": what to do about it.
export type CloseAnswer = "asked" | "close" | "stay";

declare global {
  interface Window {
    // Set by a host that holds its window open until the page answers, as the desktop app does.
    PROSPECTOR_CLOSE_HOST?: { answer: (answer: CloseAnswer) => void };
    // What that host calls when it is asked to close.
    prospectorRequestClose?: () => Promise<void>;
  }
}

const MESSAGES = {
  unsaved: {
    title: "Unsaved changes",
    text: "You have changes that haven't been saved. Closing now loses them.",
  },
  failed: {
    title: "Your changes can't be saved",
    text: "Saving failed or is taking too long. Closing now loses your latest changes.",
  },
};

// Answers a host's request to close: saves what saves itself, and warns before losing the rest.
// Without such a host, as in a browser, it does nothing.
export function CloseGuard() {
  const [problem, setProblem] = useState<Exclude<CloseCheck, "clean"> | null>(null);

  useEffect(() => {
    const host = window.PROSPECTOR_CLOSE_HOST;
    if (!host) return;
    window.prospectorRequestClose = async () => {
      host.answer("asked");
      // A check that breaks must still end in a dialog, or the app could never be closed.
      const result = await checkBeforeClose().catch(() => "failed" as const);
      if (result === "clean") host.answer("close");
      else setProblem(result);
    };
    return () => {
      delete window.prospectorRequestClose;
    };
  }, []);

  const stay = () => {
    setProblem(null);
    window.PROSPECTOR_CLOSE_HOST?.answer("stay");
  };

  if (!problem) return null;
  return (
    <Dialog open onOpenChange={(open) => !open && stay()}>
      <DialogContent>
        <DialogTitle>{MESSAGES[problem].title}</DialogTitle>
        <p className="text-muted-foreground text-sm">{MESSAGES[problem].text}</p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={stay}>
            Keep editing
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => window.PROSPECTOR_CLOSE_HOST?.answer("close")}
          >
            Close anyway
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
