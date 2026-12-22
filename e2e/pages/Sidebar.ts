import type { Locator, Page } from "@playwright/test";

// Page object for src/client/components/navigation/Sidebar.tsx.
export class SidebarPage {
  readonly root: Locator;
  readonly tree: Locator;
  readonly vault: Locator;
  readonly newShaft: Locator;
  readonly tagsLink: Locator;
  readonly smeltLink: Locator;

  constructor(readonly page: Page) {
    this.root = page.getByRole("complementary", { name: "Sidebar" });
    this.tree = this.root.getByRole("tree");
    this.vault = this.root.getByRole("region", { name: "Vault" });
    this.newShaft = this.root.getByRole("button", { name: "New shaft", exact: true });
    this.tagsLink = this.root.getByRole("link", { name: "Tags", exact: true });
    this.smeltLink = this.root.getByRole("link", { name: "Smelt", exact: true });
  }

  filter(name: "All" | "Nuggets" | "Ingots") {
    return this.root
      .getByRole("group", { name: "Show in sidebar" })
      .getByRole("button", { name, exact: true });
  }

  row(title: string) {
    return this.tree.getByRole("treeitem", { name: title, exact: true });
  }

  expand(title: string) {
    return this.row(title).locator('[data-slot="tree-toggle"]').click();
  }

  ingot(title: string) {
    return this.vault.getByRole("link", { name: title, exact: true });
  }
}
