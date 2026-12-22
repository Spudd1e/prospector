import type { ReactNode } from "react";
import { Button } from "@/client/components/ui/button";

// The three "nothing to show yet" states every mine view uses, so they read the same.

// Nothing while a view loads: a "Loading..." line that is gone a moment later reads as a flash.
export function LoadingState() {
  return null;
}

// A failed load (not a 404): says so and offers another try.
export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 p-10">
      <p className="text-heat text-sm">{message}</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

// A view with nothing in it yet: a message and, where there is one, the action that creates the first.
export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-3 p-10">
      <h2 className="font-heading text-lg font-(weight:--head-wt) tracking-(--track) [text-transform:var(--head-tf)]">
        {title}
      </h2>
      {hint && <p className="text-muted-foreground text-sm">{hint}</p>}
      {action}
    </div>
  );
}
