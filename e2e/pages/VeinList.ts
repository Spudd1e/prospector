import type { Locator, Page } from "@playwright/test";

// Page object for the Vein list on src/client/Views/pages/Home.tsx and VeinDialog.tsx.
export class VeinListPage {
  readonly newButton: Locator;
  readonly createDialog: Locator;
  readonly detailsDialog: Locator;
  readonly createTitleInput: Locator;
  readonly detailsTitleInput: Locator;
  readonly shaftSelect: Locator;

  constructor(readonly page: Page) {
    this.newButton = page.getByRole("button", { name: "New vein" });
    this.createDialog = page.getByRole("dialog", { name: "New vein" });
    this.detailsDialog = page.getByRole("dialog", { name: "Vein details" });
    this.createTitleInput = this.createDialog.getByLabel("Title");
    this.detailsTitleInput = this.detailsDialog.getByLabel("Title");
    this.shaftSelect = this.detailsDialog.getByRole("combobox", { name: "Shaft" });
  }

  async chooseShaft(title: string) {
    await this.shaftSelect.click();
    await this.page.getByRole("option", { name: title, exact: true }).click();
  }

  card(title: string): Locator {
    return this.page.getByRole("main").getByText(title, { exact: true });
  }

  detailsButton(title: string): Locator {
    return this.page.getByRole("button", { name: `Details for ${title}` });
  }
}
