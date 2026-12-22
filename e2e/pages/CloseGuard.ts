import type { Locator, Page } from "@playwright/test";

// Page object for src/client/components/CloseGuard.tsx, with a stand-in for the desktop app that
// asks the page to close and records what it answers.
export class CloseGuardPage {
  readonly unsaved: Locator;
  readonly failed: Locator;
  readonly keepEditing: Locator;
  readonly closeAnyway: Locator;

  constructor(readonly page: Page) {
    this.unsaved = page.getByRole("dialog", { name: "Unsaved changes", exact: true });
    this.failed = page.getByRole("dialog", { name: "Your changes can't be saved" });
    this.keepEditing = page.getByRole("button", { name: "Keep editing" });
    this.closeAnyway = page.getByRole("button", { name: "Close anyway" });
  }

  // Call before the first navigation.
  async installHost() {
    await this.page.addInitScript(() => {
      const answers: string[] = [];
      Object.assign(window, {
        closeAnswers: answers,
        PROSPECTOR_CLOSE_HOST: { answer: (answer: string) => answers.push(answer) },
      });
    });
  }

  // As the app's close button would.
  requestClose() {
    return this.page.evaluate(() => void window.prospectorRequestClose!());
  }

  answers() {
    return this.page.evaluate(() => (window as unknown as { closeAnswers: string[] }).closeAnswers);
  }
}
