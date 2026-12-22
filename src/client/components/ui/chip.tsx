import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "@/client/lib/utils";

const chipVariants = cva(
  "inline-flex items-center whitespace-nowrap rounded-md border bg-sunk px-2.5 py-0.5 text-xs",
  {
    variants: {
      tone: {
        default: "border-border text-foreground",
        accent: "border-border text-highlight",
        ok: "border-ok-edge text-ok",
        heat: "border-heat-edge text-heat",
      },
    },
    defaultVariants: { tone: "default" },
  },
);

function Chip({
  className,
  tone,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof chipVariants>) {
  return (
    <span
      data-slot="chip"
      className={cn(chipVariants({ tone }), className)}
      {...props}
    />
  );
}

export { Chip, chipVariants };
