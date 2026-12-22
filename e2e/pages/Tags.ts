import type { Locator, Page } from "@playwright/test";

// Page object for src/client/Views/pages/Tags.tsx, and the tag chips that lead to it.
export class TagsPage {
  readonly main: Locator;
  readonly input: Locator;
  readonly options: Locator;
  readonly prompt: Locator;
  readonly nothing: Locator;
  readonly ingots: Locator;
  readonly nuggets: Locator;
  readonly sidebarLink: Locator;
  readonly smeltThese: Locator;

  constructor(readonly page: Page) {
    this.main = page.getByRole("main");
    this.input = this.main.getByRole("combobox", { name: "Filter by tags (all must match)" });
    this.options = this.main
      .getByRole("listbox", { name: "Tag suggestions" })
      .getByRole("option");
    this.prompt = this.main.getByText("Pick a tag to see its Nuggets.");
    this.nothing = this.main.getByText("Nothing has all these tags.");
    this.ingots = this.main.getByRole("region", { name: "Ingots" });
    this.nuggets = this.main.getByRole("region", { name: "Nuggets" });
    this.smeltThese = this.main.getByRole("button", { name: "Smelt these" });
    this.sidebarLink = page
      .getByRole("complementary", { name: "Sidebar" })
      .getByRole("link", { name: "Tags", exact: true });
  }

  titles(section: Locator) {
    return section.getByRole("article").getByRole("heading");
  }

  // A tag chip that is a link, anywhere in the page's content (or within `scope`).
  chip(tag: string, scope: Locator = this.main) {
    return scope.getByRole("link", { name: tag, exact: true });
  }

  remove(tag: string) {
    return this.main.getByRole("button", { name: `Remove tag ${tag}` }).click();
  }

  loadMore(kind: "Ingots" | "Nuggets") {
    return this.main.getByRole("button", { name: `Load more ${kind}` });
  }
}
