import { expect, type Locator, type Page } from "@playwright/test";

// Page object for src/client/components/navigation/BreadcrumbTracker.tsx.
export class BreadcrumbTracker {
  readonly nav: Locator;
  readonly homeLink: Locator;
  readonly shaftSwitcher: Locator;
  readonly veinSwitcher: Locator;
  readonly nuggetSwitcher: Locator;
  // The deepest level is marked aria-current="page" and is not a link.
  readonly current: Locator;
  // Opens quick jump; it sits beside the trail.
  readonly searchBox: Locator;

  constructor(readonly page: Page) {
    this.nav = page.getByRole("navigation", { name: "Breadcrumb" });
    this.searchBox = page.getByRole("textbox", { name: "Search", exact: true });
    this.homeLink = this.nav.getByRole("link", { name: "Prospector" });
    this.shaftSwitcher = this.nav.getByRole("combobox", { name: "Switch shaft" });
    this.veinSwitcher = this.nav.getByRole("combobox", { name: "Switch vein" });
    this.nuggetSwitcher = this.nav.getByRole("combobox", { name: "Switch nugget" });
    this.current = this.nav.locator('[aria-current="page"]');
  }

  link(name: string): Locator {
    return this.nav.getByRole("link", { name, exact: true });
  }

  async clickSegment(name: string) {
    await this.link(name).click();
  }

  async switchShaft(title: string) {
    await this.shaftSwitcher.click();
    await this.page.getByRole("option", { name: title, exact: true }).click();
  }

  async switchVein(title: string) {
    await this.veinSwitcher.click();
    await this.page.getByRole("option", { name: title, exact: true }).click();
  }

  async switchNugget(title: string) {
    await this.nuggetSwitcher.click();
    await this.page.getByRole("option", { name: title, exact: true }).click();
  }

  // Asserts the trail after the home link: every entry but the last is a link,
  // the last is the current page.
  async expectTrail(titles: string[]) {
    const ancestors = titles.slice(0, -1);
    const last = titles.at(-1);
    for (const title of ancestors) {
      await expect(this.link(title)).toBeVisible();
    }
    if (last === undefined) {
      await expect(this.current).toHaveCount(0);
    } else {
      await expect(this.current).toHaveText(last);
      await expect(this.link(last)).toHaveCount(0);
    }
  }
}
