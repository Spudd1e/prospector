import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

// PRSP-66: Markdown editor core (typing behaviour of `**bold**`).
test.describe("Markdown editor: auto-save", () => {
  test.beforeEach(async ({ page, hierarchy, markdownEditor }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await markdownEditor.focus();
  });

  test("an edit auto-saves and persists after a reload", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.type("Saved text");
    await expect(markdownEditor.saveStatus).toHaveText("Saved");

    await page.reload();
    await expect.poll(() => markdownEditor.text()).toBe("Saved text");
  });

  test("a failed save shows an error", async ({ page, markdownEditor }) => {
    await page.route("**/api/nuggets/*", (route) =>
      route.request().method() === "PATCH"
        ? route.fulfill({ status: 500, body: "{}" })
        : route.continue(),
    );
    await page.keyboard.type("Won't save");
    await expect(markdownEditor.saveStatus).toHaveText("Save failed");
  });

});

test.describe("Markdown editor: heading markers stay hidden", () => {
  test.beforeEach(async ({ page, hierarchy, markdownEditor }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await markdownEditor.focus();
  });

  test("typing ## and a space makes a heading with no visible marker", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.type("## Hello");
    await expect(markdownEditor.heading(2)).toHaveText("Hello");
  });

  test("a space after the hashes formats an empty line, and repeating replaces the level", async ({
    page,
    markdownEditor,
  }) => {
    // Without the space it is just text: no heading, hashes visible.
    await page.keyboard.type("###");
    await expect(markdownEditor.heading(3)).toHaveCount(0);
    await expect.poll(() => markdownEditor.text()).toBe("###");

    await page.keyboard.type(" ");
    await expect(markdownEditor.heading(3)).toBeVisible();
    await expect(markdownEditor.heading(3)).not.toContainText("#");

    await page.keyboard.type("## ");
    await expect(markdownEditor.heading(2)).toBeVisible();
    await expect(markdownEditor.heading(3)).toHaveCount(0);

    await page.keyboard.type("# ");
    await expect(markdownEditor.heading(1)).toBeVisible();
    await expect(markdownEditor.heading(2)).toHaveCount(0);

    // Exactly one space was kept, so the text starts at the left edge.
    await page.keyboard.type("Hi");
    await expect.poll(() => markdownEditor.text()).toBe("Hi");
  });

  test("typing ### in front of the text replaces the level", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.type("## Hello");
    await page.keyboard.press("Home");
    await page.keyboard.type("### ");
    await expect(markdownEditor.heading(3)).toHaveText("Hello");
    await expect(markdownEditor.heading(2)).toHaveCount(0);
  });

  test("Backspace at the start of the text turns it back into a paragraph", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.type("## Hello");
    await page.keyboard.press("Home");
    await page.keyboard.press("Backspace");
    await expect(markdownEditor.heading(2)).toHaveCount(0);
    await expect.poll(() => markdownEditor.text()).toBe("Hello");
  });
});

test.describe("Markdown editor: joining a heading line", () => {
  test.beforeEach(async ({ page, hierarchy, markdownEditor }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await markdownEditor.focus();
    await page.keyboard.type("Intro");
    await page.keyboard.press("Enter");
    await page.keyboard.type("## Title");
    await expect(markdownEditor.heading(2)).toHaveText("Title");
  });

  test("Backspace twice at the start of a heading unwraps it, then joins only its text", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.press("Home");
    await page.keyboard.press("Backspace");
    await expect(markdownEditor.heading(2)).toHaveCount(0);
    await expect.poll(() => markdownEditor.text()).toBe("Intro\nTitle");
    await page.keyboard.press("Backspace");
    await expect.poll(() => markdownEditor.text()).toBe("IntroTitle");
  });

  test("Backspace with the cursor before the hidden marker joins without it", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.press("Home");
    await page.keyboard.press("ArrowLeft"); // steps over the hidden marker to the line start
    await page.keyboard.press("Backspace");
    await expect.poll(() => markdownEditor.text()).toBe("IntroTitle");
    await expect(markdownEditor.heading(2)).toHaveCount(0);
  });

  test("Delete at the end of the line above does the same", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("End");
    await page.keyboard.press("Delete");
    await expect.poll(() => markdownEditor.text()).toBe("IntroTitle");
    await expect(markdownEditor.heading(2)).toHaveCount(0);
  });
});

test.describe("Markdown editor: inline formatting", () => {
  test.beforeEach(async ({ page, hierarchy, markdownEditor }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await markdownEditor.focus();
  });

  test("typing ** pairs the markers, and bold renders with no visible marker", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.type("**");
    await expect.poll(() => markdownEditor.text()).toBe("****");
    await page.keyboard.type("bold");
    await expect(markdownEditor.input.locator(".cm-md-strong")).toHaveText("bold");
    await expect.poll(() => markdownEditor.text()).toBe("bold");
  });

  test("typing the closing ** steps over it instead of adding more", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.type("**bold**");
    await expect.poll(() => markdownEditor.rawText()).toBe("**bold**");
  });

  test("italic, inline code and links render with their markers hidden", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.type("*it* `code` [site](https://example.com)");
    await expect(markdownEditor.input.locator(".cm-md-em")).toHaveText("it");
    await expect(markdownEditor.input.locator(".cm-md-code")).toHaveText("code");
    await expect(markdownEditor.input.locator(".cm-md-link")).toHaveText("site");
    await expect.poll(() => markdownEditor.text()).toBe("it code site");
    await expect
      .poll(() => markdownEditor.rawText())
      .toBe("*it* `code` [site](https://example.com)");
  });

  test("formatting works inside a word", async ({ page, markdownEditor }) => {
    await page.keyboard.type("b**o**ld");
    await expect(markdownEditor.input.locator(".cm-md-strong")).toHaveText("o");
    await expect.poll(() => markdownEditor.text()).toBe("bold");
  });

  test("the cursor steps over hidden markers and Backspace deletes text, not markers", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.type("**bold**");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.type("Z");
    await expect.poll(() => markdownEditor.rawText()).toBe("**boldZ**");

    await page.keyboard.press("Backspace");
    await expect.poll(() => markdownEditor.rawText()).toBe("**bold**");
  });

  test("joining lines keeps inline formatting and never trims it", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.type("intro");
    await page.keyboard.press("Enter");
    await page.keyboard.type("**bold**");
    await page.keyboard.press("Home");
    await page.keyboard.press("Backspace");
    await expect.poll(() => markdownEditor.rawText()).toBe("intro**bold**");
    await expect(markdownEditor.input.locator(".cm-md-strong")).toHaveText("bold");
  });

  test("a half-typed closing marker shows raw instead of hiding the cursor inside it", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.type("**bold*");
    await expect.poll(() => markdownEditor.text()).toBe("bold**");
    await page.keyboard.type("x");
    await expect.poll(() => markdownEditor.rawText()).toBe("**bold*x*");
    // Now an unclosed `**` plus italic `x`.
    await expect.poll(() => markdownEditor.text()).toBe("**boldx");
  });

  test("Backspace after a closing marker deletes the last visible character", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.type("**bold**");
    await page.keyboard.press("End");
    await page.keyboard.press("Backspace");
    await expect.poll(() => markdownEditor.rawText()).toBe("**bol**");
  });

  test("Delete at the start of a line deletes the first visible character", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.type("**bold**");
    await page.keyboard.press("Home");
    await page.keyboard.press("Delete");
    await expect.poll(() => markdownEditor.rawText()).toBe("**old**");
  });

  test("Backspace after a link doesn't delete its hidden URL", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.type("[site](https://example.com)");
    await page.keyboard.press("End");
    await page.keyboard.press("Backspace");
    await expect.poll(() => markdownEditor.rawText()).toBe("[sit](https://example.com)");
  });

  test("a link shows its raw Markdown while the cursor is inside it", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.type("[site](https://example.com) end");
    await expect(markdownEditor.input.locator(".cm-md-link")).toHaveText("site");
    await page.keyboard.press("Home");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(markdownEditor.input.locator(".cm-md-link")).toHaveCount(0);
    await expect.poll(() => markdownEditor.text()).toBe("[site](https://example.com) end");
    await page.keyboard.press("End");
    await expect(markdownEditor.input.locator(".cm-md-link")).toHaveText("site");
  });

  test("a bullet and a lone * don't leave a stray closing star", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.type("* item");
    await expect.poll(() => markdownEditor.text()).toBe("* item");
    await page.keyboard.press("Enter");
    await page.keyboard.type("a * b");
    await expect.poll(() => markdownEditor.text()).toBe("* item\n* a * b");
  });

  test("nothing is paired inside a code block", async ({ page, markdownEditor }) => {
    await page.keyboard.type("```");
    await page.keyboard.press("Enter");
    await page.keyboard.type("f(**kw)");
    await expect.poll(() => markdownEditor.text()).toContain("f(**kw)");
    await expect.poll(() => markdownEditor.text()).not.toContain("kw**");
  });

  test("Backspace inside an empty pair removes both sides", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.type("**");
    await page.keyboard.press("Backspace");
    await expect.poll(() => markdownEditor.text()).toBe("");
  });
});

test.describe("Markdown editor: task lists, quotes, rules and code blocks", () => {
  test.beforeEach(async ({ page, hierarchy, markdownEditor }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await markdownEditor.focus();
  });

  test("a task renders as a checkbox, and toggling it persists after a reload", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.type("- [ ] todo");
    const box = markdownEditor.input.locator("input[type=checkbox]");
    await expect(box).not.toBeChecked();
    await expect.poll(() => markdownEditor.text()).toBe("todo");

    await box.click();
    await expect(box).toBeChecked();
    await expect.poll(() => markdownEditor.rawText()).toBe("- [x] todo");
    await expect(markdownEditor.saveStatus).toHaveText("Saved");

    await page.reload();
    await expect(markdownEditor.input.locator("input[type=checkbox]")).toBeChecked();
    await expect.poll(() => markdownEditor.rawText()).toBe("- [x] todo");
  });

  test("Backspace at the start of a task's text unwraps it", async ({ page, markdownEditor }) => {
    await page.keyboard.type("- [ ] todo");
    await page.keyboard.press("Home"); // before the checkbox
    await page.keyboard.press("ArrowRight"); // over it, to the start of the text
    await page.keyboard.press("Backspace");
    await expect(markdownEditor.input.locator("input[type=checkbox]")).toHaveCount(0);
    await expect.poll(() => markdownEditor.rawText()).toBe("todo");
  });

  test("a blockquote hides its marker, and Backspace at the start unwraps it", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.type("> quoted");
    await expect(markdownEditor.input.locator(".cm-md-quote")).toHaveText("quoted");
    await expect.poll(() => markdownEditor.rawText()).toBe("> quoted");

    await page.keyboard.press("Home");
    await page.keyboard.press("Backspace");
    await expect(markdownEditor.input.locator(".cm-md-quote")).toHaveCount(0);
    await expect.poll(() => markdownEditor.rawText()).toBe("quoted");
  });

  test("a horizontal rule renders as a rule, and Backspace removes it", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.type("---");
    await expect(markdownEditor.input.locator(".cm-md-hr")).toBeVisible();
    await expect.poll(() => markdownEditor.text()).toBe("");
    await page.keyboard.press("Backspace");
    await expect.poll(() => markdownEditor.rawText()).toBe("");
    await expect(markdownEditor.input.locator(".cm-md-hr")).toHaveCount(0);
  });

  test("dashes under text make a heading, not a rule", async ({ page, markdownEditor }) => {
    await page.keyboard.type("Title");
    await page.keyboard.press("Enter");
    await page.keyboard.type("---");
    await expect.poll(() => markdownEditor.rawText()).toBe("Title\n---");
    await expect(markdownEditor.input.locator(".cm-md-hr")).toHaveCount(0);
  });

  test("a code block hides its fences and keeps language highlighting", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.type("```js");
    await page.keyboard.press("Enter");
    await page.keyboard.type("const x = 1");
    await page.keyboard.press("Enter");
    await page.keyboard.type("```");
    await page.keyboard.press("Enter");
    await page.keyboard.type("after");
    await expect.poll(() => markdownEditor.rawText()).toBe("```js\nconst x = 1\n```\nafter");

    // Cursor outside the block: no fences, a language label, highlighted tokens.
    await expect(markdownEditor.input.locator(".cm-md-codeblock")).toHaveCount(3);
    await expect(markdownEditor.input.locator(".cm-md-fence").first()).toHaveText("js");
    await expect.poll(() => markdownEditor.text()).not.toContain("```");
    // The middle line holds only code, so a span there is a highlighted token.
    await expect(
      markdownEditor.input.locator(
        ".cm-md-codeblock:not(.cm-md-codeblock-first):not(.cm-md-codeblock-last) span",
      ).first(),
    ).toBeVisible();

    // Cursor inside: the fences show raw so the language can be edited.
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    await expect.poll(() => markdownEditor.text()).toContain("```js");
  });

  test("Backspace unwraps a later task item or quote line instead of nesting it", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.type("- [ ] a");
    await page.keyboard.press("Enter");
    await page.keyboard.type("b");
    await page.keyboard.press("Home"); // before the checkbox
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Backspace");
    await expect.poll(() => markdownEditor.rawText()).toBe("- [ ] a\nb");
  });

  test("a quote's second line unwraps with Backspace", async ({ page, markdownEditor }) => {
    await page.keyboard.type("> a");
    await page.keyboard.press("Enter");
    await page.keyboard.type("b");
    await page.keyboard.press("Home");
    await page.keyboard.press("Backspace");
    await expect.poll(() => markdownEditor.rawText()).toBe("> a\nb");
  });

  test("a task in an ordered list stays raw", async ({ page, markdownEditor }) => {
    await page.keyboard.type("1. [ ] todo");
    await expect.poll(() => markdownEditor.text()).toBe("1. [ ] todo");
    await expect(markdownEditor.input.locator("input[type=checkbox]")).toHaveCount(0);
  });

  test("a task inside a quote toggles the right character", async ({ page, markdownEditor }) => {
    await page.keyboard.type("> - [ ] todo");
    const box = markdownEditor.input.locator("input[type=checkbox]");
    await box.click();
    await expect.poll(() => markdownEditor.rawText()).toBe("> - [x] todo");
  });

  test("a hyphen typed under a line doesn't turn that line's text red", async ({
    page,
    markdownEditor,
  }) => {
    const color = (n: number) =>
      markdownEditor.input
        .locator(".cm-line")
        .nth(n)
        .evaluate((el) => getComputedStyle(el.querySelector("span") ?? el).color);
    await page.keyboard.type("plain");
    const before = await color(0);
    await page.keyboard.press("Enter");
    await page.keyboard.type("-");
    await expect.poll(() => color(0)).toBe(before);
  });

  test("clicking a checkbox leaves the editor focused so typing continues", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.type("- [ ] todo");
    await markdownEditor.input.blur();
    await markdownEditor.input.locator("input[type=checkbox]").click();
    await page.keyboard.type("!");
    await expect.poll(() => markdownEditor.rawText()).toBe("- [x] todo!");
  });

  test("the caret sits clear of the checkbox on an empty task", async ({ page, markdownEditor }) => {
    await page.keyboard.type("- [ ] ");
    const box = await markdownEditor.input.locator("input[type=checkbox]").boundingBox();
    const caret = await page.locator(".cm-cursor").boundingBox();
    expect(caret!.x).toBeGreaterThan(box!.x + box!.width + 3);
  });

  test("the caret on an empty line is inside the editor, not clipped at its edge", async ({
    page,
    markdownEditor,
  }) => {
    await page.keyboard.type("hello");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    const caret = await page.locator(".cm-cursor").boundingBox();
    const scroller = await page.locator(".cm-scroller").boundingBox();
    expect(caret!.x).toBeGreaterThanOrEqual(scroller!.x);
    await expect(markdownEditor.input).toBeFocused();
  });
});

// PRSP-71: formatting inspector chip, shown in the live preview (the only mode).
test.describe("Markdown editor: formatting inspector", () => {
  test.beforeEach(async ({ page, hierarchy, markdownEditor }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await markdownEditor.input.focus();
  });

  test("shows the heading level and an inline style, and follows the cursor", async ({
    page,
    markdownEditor,
  }) => {
    const chip = markdownEditor.formatChip;
    await page.keyboard.type("## Title");
    await expect(chip).toHaveText("Heading 2");

    await page.keyboard.press("Enter");
    await page.keyboard.type("plain");
    await expect(chip).toHaveCount(0);

    await page.keyboard.press("ArrowUp");
    await expect(chip).toHaveText("Heading 2");

    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("End");
    await page.keyboard.type(" **bold");
    await expect(chip).toHaveText("Bold");
  });
});

// PRSP-259: Markdown features help.
test.describe("Markdown editor: features help", () => {
  test("the help button opens the supported features by category and Escape closes it", async ({
    page,
    hierarchy,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    const button = page.getByRole("button", { name: "Markdown features" });
    await button.click();

    const dialog = page.getByRole("dialog", { name: "Markdown features" });
    for (const title of ["Text", "Structure", "Lists", "Code", "Links"]) {
      await expect(dialog.getByRole("heading", { name: title })).toBeVisible();
    }
    await expect(dialog.getByText("**bold**")).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(button).toBeFocused();
  });
});
