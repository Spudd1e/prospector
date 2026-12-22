import { expect, type Locator, type Page } from "@playwright/test";

// Page object for src/client/components/navigation/QuickJump.tsx.
export class QuickJumpPage {
  readonly dialog: Locator;
  readonly input: Locator;
  readonly results: Locator;
  readonly selected: Locator;
  readonly message: Locator;

  constructor(readonly page: Page) {
    this.dialog = page.getByRole("dialog", { name: "Quick jump" });
    this.input = this.dialog.getByRole("combobox", { name: "Search" });
    this.results = this.dialog.getByRole("option");
    this.selected = this.dialog.getByRole("option", { selected: true });
    this.message = this.dialog.getByRole("status");
  }

  // By type and title: a title alone also appears in the paths of what is inside it.
  result(kind: "Shaft" | "Vein" | "Nugget" | "Ingot", title: string): Locator {
    return this.dialog.getByRole("option", { name: new RegExp(`^${kind} ${title}`) });
  }

  // The bolded words of a result.
  matches(result: Locator): Locator {
    return result.locator("strong");
  }

  // Control+K is the shortcut everywhere but macOS. The header must be up, so the app is listening.
  async open() {
    await expect(this.page.getByRole("navigation", { name: "Breadcrumb" })).toBeVisible();
    await this.page.keyboard.press(process.platform === "darwin" ? "Meta+k" : "Control+k");
    await expect(this.input).toBeFocused();
  }

  async search(text: string) {
    await this.open();
    await this.input.fill(text);
  }
}
