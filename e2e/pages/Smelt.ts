import type { Locator, Page } from "@playwright/test";

// Page object for src/client/Views/pages/Smelt.tsx, and the ways into it.
export class SmeltPage {
  readonly heading: Locator;
  readonly search: Locator;
  readonly picker: Locator;
  // Titles of the listed Nuggets, in order.
  readonly results: Locator;
  readonly chosen: Locator;
  readonly titleInput: Locator;
  readonly descriptionInput: Locator;
  readonly smeltButton: Locator;
  readonly cancel: Locator;
  readonly tagInput: Locator;
  readonly tagOptions: Locator;
  readonly selectAll: Locator;
  readonly clearSelection: Locator;
  readonly loadMore: Locator;
  readonly removeVeinFilter: Locator;
  readonly leaveDialog: Locator;
  readonly sidebarLink: Locator;
  readonly mainLink: Locator;
  // The Vein page's controls.
  readonly selectToggle: Locator;
  readonly veinSmeltButton: Locator;

  constructor(readonly page: Page) {
    const main = page.getByRole("main");
    this.heading = main.getByRole("heading", { level: 1 });
    this.search = main.getByRole("searchbox", { name: "Search all Veins" });
    this.picker = main.getByRole("region", { name: "Nuggets to pick" });
    this.results = this.picker.getByRole("article").getByRole("heading");
    this.chosen = main.getByRole("list", { name: "Nuggets in order" }).getByRole("listitem");
    this.titleInput = main.getByLabel("Title");
    this.descriptionInput = main.getByLabel("Description (optional)");
    this.smeltButton = main.getByRole("button", { name: "Smelt Ingot" });
    this.cancel = main.getByRole("button", { name: "Cancel" });
    this.tagInput = main.getByRole("combobox", { name: "Filter by tags" });
    this.tagOptions = main
      .getByRole("listbox", { name: "Tag suggestions" })
      .getByRole("option");
    this.selectAll = main.getByRole("button", { name: /^Select all \d+$/ });
    this.clearSelection = main.getByRole("button", { name: "Clear selection" });
    this.loadMore = main.getByRole("button", { name: "Load more" });
    this.removeVeinFilter = main.getByRole("button", { name: "Remove the Vein filter" });
    this.leaveDialog = page.getByRole("dialog", { name: "Leave without smelting?" });
    this.sidebarLink = page
      .getByRole("complementary", { name: "Sidebar" })
      .getByRole("link", { name: "Smelt", exact: true });
    this.mainLink = main.getByRole("link", { name: "Smelt", exact: true });
    this.selectToggle = main.getByRole("button", { name: "Select", exact: true });
    this.veinSmeltButton = main.getByRole("button", { name: "Smelt", exact: true });
  }

  pick(title: string) {
    return this.page.getByRole("checkbox", { name: `Select ${title}` });
  }

  moveUp(title: string) {
    return this.page.getByRole("button", { name: `Move ${title} up` }).click();
  }

  remove(title: string) {
    return this.page.getByRole("button", { name: `Remove ${title}`, exact: true }).click();
  }

  async addTag(tag: string) {
    await this.tagInput.fill(tag);
    await this.page.keyboard.press("Enter");
  }

  removeTag(tag: string) {
    return this.page.getByRole("button", { name: `Remove tag ${tag}` }).click();
  }

  card(title: string) {
    return this.picker.getByRole("article").filter({ hasText: title });
  }
}
