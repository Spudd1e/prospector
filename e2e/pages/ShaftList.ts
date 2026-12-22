import type { Locator, Page } from "@playwright/test";

// Page object for the Shaft list on src/client/Views/pages/Home.tsx and ShaftDialog.tsx.
export class ShaftListPage {
  readonly newButton: Locator;
  readonly createDialog: Locator;
  readonly detailsDialog: Locator;
  readonly createTitleInput: Locator;
  readonly detailsTitleInput: Locator;
  readonly notFound: Locator;

  constructor(readonly page: Page) {
    this.newButton = page.getByRole("main").getByRole("button", { name: "New shaft", exact: true });
    this.createDialog = page.getByRole("dialog", { name: "New shaft" });
    this.detailsDialog = page.getByRole("dialog", { name: "Shaft details" });
    this.createTitleInput = this.createDialog.getByLabel("Title");
    this.detailsTitleInput = this.detailsDialog.getByLabel("Title");
    this.notFound = page.getByRole("alert").filter({ hasText: "Shaft not found" });
  }

  card(title: string): Locator {
    // Scoped to the page body: the header's Shaft dropdown also lists every title.
    return this.page.getByRole("main").getByText(title, { exact: true });
  }

  detailsButton(title: string): Locator {
    return this.page.getByRole("button", { name: `Details for ${title}` });
  }
}
