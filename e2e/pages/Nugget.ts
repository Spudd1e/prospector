import type { Locator, Page } from "@playwright/test";

// Page object for src/client/Views/pages/Nugget.tsx.
export class NuggetPage {
  readonly heading: Locator;
  readonly content: Locator;
  readonly tags: Locator;
  readonly notFound: Locator;

  readonly detailsButton: Locator;
  readonly copyLinkButton: Locator;
  readonly dialog: Locator;
  readonly titleInput: Locator;
  readonly tagsInput: Locator;
  readonly tagOptions: Locator;
  readonly chosenTags: Locator;
  readonly discardDialog: Locator;
  readonly shaftSelect: Locator;
  readonly veinSelect: Locator;
  readonly dialogError: Locator;

  constructor(readonly page: Page) {
    this.detailsButton = page.getByRole("button", { name: "Details" });
    this.copyLinkButton = page.getByRole("button", { name: /^(Copy link|Copied)$/ });
    this.dialog = page.getByRole("dialog", { name: "Nugget details" });
    this.titleInput = this.dialog.getByLabel("Title");
    this.tagsInput = this.dialog.getByLabel(/^Tags/);
    this.tagOptions = this.dialog
      .getByRole("listbox", { name: "Tag suggestions" })
      .getByRole("option");
    this.chosenTags = this.dialog.getByRole("list", { name: "Chosen" }).getByRole("listitem");
    this.discardDialog = page.getByRole("dialog", { name: "Discard unsaved changes?" });
    this.shaftSelect = this.dialog.getByRole("combobox", { name: "Shaft" });
    this.veinSelect = this.dialog.getByRole("combobox", { name: "Vein" });
    this.dialogError = this.dialog.getByRole("alert");
    this.heading = page.getByRole("heading", { level: 1 });
    this.content = page.getByTestId("nugget-content");
    this.tags = page.getByRole("list", { name: "Tags" }).getByRole("listitem");
    this.notFound = page.getByRole("alert").filter({ hasText: "Nugget not found" });
  }

  // The pickers are app-styled dropdowns: open one, then click the option in its listbox.
  async chooseVein(title: string) {
    await this.veinSelect.click();
    await this.page.getByRole("option", { name: title, exact: true }).click();
  }

  removeTag(tag: string) {
    return this.dialog.getByRole("button", { name: `Remove tag ${tag}` }).click();
  }
}
