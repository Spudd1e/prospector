import { CircleHelp } from "lucide-react";
import { Button } from "@/client/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/client/components/ui/dialog";
import { MARKDOWN_FEATURES } from "./markdownFeatures";

// A help button that opens a reference of the Markdown the editor supports.
export function MarkdownHelp() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" aria-label="Markdown features">
          <CircleHelp aria-hidden />
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogTitle>Markdown features</DialogTitle>
        <div className="grid gap-5">
          {MARKDOWN_FEATURES.map((category) => (
            <section key={category.title} aria-labelledby={`md-help-${category.title}`}>
              <h3
                id={`md-help-${category.title}`}
                className="text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase"
              >
                {category.title}
              </h3>
              <dl className="grid gap-2">
                {category.features.map((feature) => (
                  <div
                    key={feature.name}
                    className="grid items-start gap-1 sm:grid-cols-[1fr_1.4fr] sm:gap-3"
                  >
                    <dt className="text-sm">{feature.name}</dt>
                    <dd>
                      <code className="bg-muted block rounded px-2 py-1 text-xs break-words whitespace-pre-wrap">
                        {feature.syntax}
                      </code>
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
