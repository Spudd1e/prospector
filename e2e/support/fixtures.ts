import { test as base } from "@playwright/test";
import { createApi, type Api, type Hierarchy } from "./api";
import { BreadcrumbTracker } from "../pages/BreadcrumbTracker";
import { NuggetPage } from "../pages/Nugget";
import { CloseGuardPage } from "../pages/CloseGuard";
import { LinkPopoverPage } from "../pages/LinkPopover";
import { MarkdownEditorPage } from "../pages/MarkdownEditor";
import { ShaftListPage } from "../pages/ShaftList";
import { VeinListPage } from "../pages/VeinList";
import { NuggetListPage } from "../pages/NuggetList";
import { SmeltPage } from "../pages/Smelt";
import { TagsPage } from "../pages/Tags";
import { SidebarPage } from "../pages/Sidebar";
import { QuickJumpPage } from "../pages/QuickJump";
import { TrashPage } from "../pages/Trash";
import { UsedInPage } from "../pages/UsedIn";

type Fixtures = {
  nuggetList: NuggetListPage;
  veinList: VeinListPage;
  shaftList: ShaftListPage;
  api: Api;
  hierarchy: Hierarchy;
  breadcrumb: BreadcrumbTracker;
  nuggetPage: NuggetPage;
  markdownEditor: MarkdownEditorPage;
  linkPopover: LinkPopoverPage;
  closeGuard: CloseGuardPage;
  smeltPage: SmeltPage;
  tagsPage: TagsPage;
  sidebar: SidebarPage;
  quickJump: QuickJumpPage;
  trash: TrashPage;
  usedIn: UsedInPage;
};

// Import `test` and `expect` from here in every *.e2e.ts file.
// New page objects and seed data get added as fixtures below.
export const test = base.extend<Fixtures>({
  api: async ({ request }, use) => {
    await use(createApi(request));
  },
  hierarchy: async ({ api }, use) => {
    await use(await api.seedHierarchy());
  },
  breadcrumb: async ({ page }, use) => {
    await use(new BreadcrumbTracker(page));
  },
  nuggetPage: async ({ page }, use) => {
    await use(new NuggetPage(page));
  },
  nuggetList: async ({ page }, use) => {
    await use(new NuggetListPage(page));
  },
  veinList: async ({ page }, use) => {
    await use(new VeinListPage(page));
  },
  shaftList: async ({ page }, use) => {
    await use(new ShaftListPage(page));
  },
  markdownEditor: async ({ page }, use) => {
    await use(new MarkdownEditorPage(page));
  },
  tagsPage: async ({ page }, use) => {
    await use(new TagsPage(page));
  },
  sidebar: async ({ page }, use) => {
    await use(new SidebarPage(page));
  },
  quickJump: async ({ page }, use) => {
    await use(new QuickJumpPage(page));
  },
  trash: async ({ page }, use) => {
    await use(new TrashPage(page));
  },
  usedIn: async ({ page }, use) => {
    await use(new UsedInPage(page));
  },
  smeltPage: async ({ page }, use) => {
    await use(new SmeltPage(page));
  },
  closeGuard: async ({ page }, use) => {
    await use(new CloseGuardPage(page));
  },
  linkPopover: async ({ page }, use) => {
    await use(new LinkPopoverPage(page));
  },
});

export { expect } from "@playwright/test";
