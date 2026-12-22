import type { Locator, Page } from "@playwright/test";

// Page object for src/client/components/editor/MarkdownEditor.tsx.
export class MarkdownEditorPage {
  readonly input: Locator;
  readonly saveStatus: Locator;
  readonly formatChip: Locator;
  // The Nuggets suggested after typing `[[`.
  readonly suggestions: Locator;

  constructor(readonly page: Page) {
    this.input = page.getByRole("textbox", { name: "Markdown editor" });
    this.saveStatus = page.getByRole("status");
    this.formatChip = page.getByRole("group", { name: "Formatting at cursor" });
    this.suggestions = page.getByRole("listbox").getByRole("option");
  }

  // A heading line of the given level. The editor's own role hides children from
  // getByRole, so this matches the role/aria-level attributes directly.
  heading(level: number): Locator {
    return this.input.locator(`[role="heading"][aria-level="${level}"]`);
  }

  // A heading line anywhere in the page area, read-only text included, by what it says.
  headingLine(text: string): Locator {
    return this.page.getByRole("main").locator(".cm-md-h", { hasText: text });
  }

  async focus() {
    await this.input.click();
  }

  // The visible text, lines separated by "\n". While the cursor is on a line, that
  // line shows its raw Markdown.
  async text() {
    return (await this.input.innerText()).replace(/\n$/, "");
  }

  // The raw Markdown document, read from the CodeMirror state: live preview hides markers
  // from the visible text. Doesn't touch focus, the cursor or the mode.
  async rawText() {
    return this.input.evaluate(
      (el) =>
        // CodeMirror's own DOM back-pointer, as EditorView.findFromDOM reads it.
        (el as unknown as { cmTile: { root: { view: { state: { doc: { toString(): string } } } } } })
          .cmTile.root.view.state.doc.toString(),
    );
  }
}
