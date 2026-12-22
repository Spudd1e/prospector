import type { Locator, Page } from "@playwright/test";

// Page object for the Nugget list on src/client/Views/pages/Home.tsx (Vein view).
export class NuggetListPage {
  readonly newButton: Locator;
  readonly empty: Locator;

  constructor(readonly page: Page) {
    this.newButton = page.getByRole("button", { name: "New nugget" });
    this.empty = page.getByText("No nuggets in this vein yet.");
  }

  link(title: string): Locator {
    return this.page.getByRole("main").getByRole("link", { name: title, exact: true });
  }
}
