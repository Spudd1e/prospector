import type { Locator, Page } from "@playwright/test";

// Page object for src/client/components/editor/extensions/linkPopover.ts.
export class LinkPopoverPage {
  readonly dialog: Locator;
  readonly textField: Locator;
  readonly urlField: Locator;
  readonly openButton: Locator;

  constructor(readonly page: Page) {
    this.dialog = page.getByRole("dialog", { name: "Edit link" });
    this.textField = this.dialog.getByRole("textbox", { name: "Link text" });
    this.urlField = this.dialog.getByRole("textbox", { name: "Link URL" });
    this.openButton = this.dialog.getByRole("button", { name: "Open link" });
  }

  // The same on a page that only shows the text, such as an Ingot, where it has no textbox role.
  readOnlyLink(text: string): Locator {
    return this.page.getByRole("main").locator(".cm-md-link", { hasText: text });
  }

  // A link marked as broken, by what its tooltip says.
  marked(title: "In the Trash" | "Missing Nugget"): Locator {
    return this.page.getByRole("main").getByTitle(title);
  }

  // A rendered (live preview) link in the editor, found by its visible text.
  link(text: string): Locator {
    return this.page
      .getByRole("textbox", { name: "Markdown editor" })
      .locator(".cm-md-link", { hasText: text });
  }
}
