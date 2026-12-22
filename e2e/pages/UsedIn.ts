import type { Locator, Page } from "@playwright/test";

// Page object for src/client/Views/components/UsedInFlyover.tsx.
export class UsedInPage {
  // Named "Used in" plus the count once it has loaded.
  readonly openButton: Locator;
  readonly flyover: Locator;
  readonly linkedFrom: Locator;
  readonly ingots: Locator;
  readonly empty: Locator;
  readonly error: Locator;
  readonly retryButton: Locator;

  constructor(readonly page: Page) {
    this.openButton = page.getByRole("button", { name: /^Used in/ });
    this.flyover = page.getByRole("dialog", { name: "Used in" });
    this.linkedFrom = this.flyover.getByRole("region", { name: /Linked from/ }).getByRole("listitem");
    this.ingots = this.flyover.getByRole("region", { name: /Smelted into/ }).getByRole("listitem");
    this.empty = this.flyover.getByText("Not used anywhere yet.");
    this.error = this.flyover.getByRole("alert");
    this.retryButton = this.flyover.getByRole("button", { name: "Try again" });
  }

  link(title: string): Locator {
    return this.flyover.getByRole("link", { name: title });
  }
}
