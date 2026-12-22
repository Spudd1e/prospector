import type { Locator, Page } from "@playwright/test";

// Page object for the Trash flyover, opened from the header.
export class TrashPage {
  readonly openButton: Locator;
  readonly flyover: Locator;
  // Disabled while a restore or delete is in progress, when the flyover won't close.
  readonly doneButton: Locator;

  constructor(readonly page: Page) {
    this.openButton = page.getByRole("button", { name: "Trash" });
    this.flyover = page.getByRole("dialog", { name: "Trash" });
    this.doneButton = this.flyover.getByRole("button", { name: "Done" });
  }

  restoreButton(title: string): Locator {
    return this.flyover
      .getByRole("listitem")
      .filter({ hasText: title })
      .getByRole("button", { name: "Restore" });
  }
}
