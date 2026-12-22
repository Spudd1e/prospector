import type { Api } from "./support/api";
import { test, expect } from "./support/fixtures";
import { routes } from "./support/routes";

// PRSP-170: the quick-jump modal. Search covers the whole shared database, so each test searches
// for a word of its own.
const uniqueWord = () => `jump${Math.random().toString(36).slice(2, 8)}`;

// One of each kind, all with `word` in the title.
async function seed(api: Api) {
  const word = uniqueWord();
  const shaft = await api.createShaft(`${word} shaft`);
  const vein = await api.createVein(shaft.id, `${word} vein`);
  const nugget = await api.createNugget(vein.id, `${word} nugget`, `All about ${word} here`);
  const ingot = await api.createIngot([nugget.id], `${word} ingot`);
  return { word, shaft, vein, nugget, ingot };
}

test.describe("Quick jump", () => {
  test("shows each result's type, path and snippet with the matched words bolded", async ({
    page,
    api,
    quickJump,
  }) => {
    const { word, shaft, vein, nugget, ingot } = await seed(api);
    await page.goto(routes.home());
    await quickJump.search(word);

    await expect(quickJump.results).toHaveCount(4);
    await expect(quickJump.result("Shaft", shaft.title)).toBeVisible();
    await expect(quickJump.result("Vein", vein.title)).toContainText(shaft.title);
    const found = quickJump.result("Nugget", nugget.title);
    await expect(found).toContainText(`${shaft.title} › ${vein.title}`);
    await expect(found).toContainText(`All about ${word} here`);
    await expect(quickJump.matches(found)).toHaveText([word, word]);
    await expect(quickJump.result("Ingot", ingot.title)).toContainText("Vault");
  });

  test("opens each kind by keyboard, closes and updates the breadcrumb", async ({
    page,
    api,
    quickJump,
    breadcrumb,
  }) => {
    const { shaft, vein, nugget, ingot } = await seed(api);
    const targets = [
      { title: shaft.title, url: routes.shaft(shaft.id), trail: [shaft.title] },
      { title: vein.title, url: routes.vein(shaft.id, vein.id), trail: [shaft.title, vein.title] },
      {
        title: nugget.title,
        url: routes.nugget(shaft.id, vein.id, nugget.id),
        trail: [shaft.title, vein.title, nugget.title],
      },
      { title: ingot.title, url: routes.ingot(ingot.id), trail: ["Vault", ingot.title] },
    ];
    await page.goto(routes.home());

    for (const { title, url, trail } of targets) {
      await quickJump.search(title);
      // The exact title comes first.
      await expect(quickJump.selected).toContainText(title);
      await quickJump.input.press("Enter");

      await expect(page).toHaveURL(url);
      await expect(quickJump.dialog).toBeHidden();
      await breadcrumb.expectTrail(trail);
    }
  });

  test("arrows move the selection, stopping at the ends, and a click opens", async ({
    page,
    api,
    quickJump,
  }) => {
    const word = uniqueWord();
    const first = await api.createShaft(`${word} one`);
    await api.createShaft(`${word} two`);
    await page.goto(routes.home());
    await quickJump.search(word);
    await expect(quickJump.results).toHaveCount(2);
    const titles = await quickJump.results.allInnerTexts();

    await quickJump.input.press("ArrowUp");
    await expect(quickJump.selected).toHaveText(titles[0]!, { useInnerText: true });
    await quickJump.input.press("ArrowDown");
    await quickJump.input.press("ArrowDown");
    await expect(quickJump.selected).toHaveText(titles[1]!, { useInnerText: true });

    await quickJump.result("Shaft", first.title).click();
    await expect(page).toHaveURL(routes.shaft(first.id));
    await expect(quickJump.dialog).toBeHidden();
  });

  test("opens while the editor has focus, and Esc returns to it", async ({
    page,
    hierarchy,
    markdownEditor,
    quickJump,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.nugget(shaft.id, vein.id, nugget.id));
    await markdownEditor.focus();
    await expect(markdownEditor.input).toBeFocused();

    await quickJump.open();
    await expect(quickJump.message).toHaveText("Type to search Shafts, Veins, Nuggets and Ingots");
    await page.keyboard.press("Escape");

    await expect(quickJump.dialog).toBeHidden();
    await expect(markdownEditor.input).toBeFocused();
  });

  test("says when nothing matches, and when the search fails", async ({ page, quickJump }) => {
    const word = uniqueWord();
    await page.goto(routes.home());
    await quickJump.search(word);
    await expect(quickJump.message).toHaveText(`No matches for “${word}”`);

    await page.route("**/api/search**", (route) => route.fulfill({ status: 500, json: {} }));
    await quickJump.input.fill(`${word}x`);
    await expect(quickJump.message).toHaveText("Search failed. Try again");
  });

  test("Enter waits for the results of what has been typed", async ({ page, api, quickJump }) => {
    const first = await api.createShaft(`${uniqueWord()} shown`);
    await page.route("**/api/search**", async (route) => {
      // Never answered: the old results stay up for as long as the test looks.
      if (!route.request().url().includes("pending")) await route.continue();
    });
    await page.goto(routes.home());
    await quickJump.search(first.title);
    await expect(quickJump.results).toHaveCount(1);

    await quickJump.input.fill(`${first.title} pending`);
    await quickJump.input.press("Enter");

    await expect(quickJump.dialog).toBeVisible();
    await expect(page).toHaveURL(routes.home());
  });

  test("a slow earlier response never replaces newer results", async ({ page, api, quickJump }) => {
    const slow = await api.createShaft(`${uniqueWord()} slow`);
    const fast = await api.createShaft(`${uniqueWord()} fast`);
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/api/search**", async (route) => {
      if (route.request().url().includes("slow")) await held;
      await route.continue();
    });
    await page.goto(routes.home());
    const asked = page.waitForRequest((r) => r.url().includes("slow"));
    await quickJump.search(slow.title);
    await asked;

    await quickJump.input.fill(fast.title);
    await expect(quickJump.results).toContainText([fast.title]);
    const answered = page.waitForResponse((r) => r.url().includes("slow"));
    release();
    await (await answered).finished();

    // Time for the page to act on the late response, had it been going to.
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 200)));
    await expect(quickJump.results).toHaveCount(1);
    await expect(quickJump.results).toContainText([fast.title]);
  });
});

test.describe("Header search box", () => {
  // PRSP-23: the box in the header opens quick jump.
  test("a click opens quick jump, and Esc returns to the box without reopening it", async ({
    page,
    breadcrumb,
    quickJump,
  }) => {
    await page.goto(routes.home());
    await breadcrumb.searchBox.click();
    await expect(quickJump.input).toBeFocused();

    await page.keyboard.press("Escape");

    await expect(breadcrumb.searchBox).toBeFocused();
    await expect(quickJump.dialog).toBeHidden();
    // Clicking the box it returned to still opens it.
    await breadcrumb.searchBox.click();
    await expect(quickJump.input).toBeFocused();
  });

  test("focusing the box opens quick jump", async ({ page, breadcrumb, quickJump }) => {
    await page.goto(routes.home());
    await breadcrumb.searchBox.focus();

    await expect(quickJump.input).toBeFocused();
  });

  test("typing in the box carries the text into quick jump", async ({
    page,
    api,
    breadcrumb,
    quickJump,
  }) => {
    const shaft = await api.createShaft(`${uniqueWord()} carried`);
    await page.goto(routes.home());
    await breadcrumb.searchBox.focus();
    await expect(quickJump.input).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(quickJump.dialog).toBeHidden();
    // Focus returns just after the dialog goes; a key pressed before that is lost.
    await expect(breadcrumb.searchBox).toBeFocused();

    const [first, ...rest] = shaft.title;
    await page.keyboard.press(first!);
    await expect(quickJump.input).toBeFocused();
    // The next characters follow the first rather than replacing it.
    await page.keyboard.type(rest.join(""));

    await expect(quickJump.input).toHaveValue(shaft.title);
    await expect(quickJump.result("Shaft", shaft.title)).toBeVisible();
    // The box keeps none of it.
    await page.keyboard.press("Escape");
    await expect(breadcrumb.searchBox).toHaveValue("");
  });

  test("Enter or the down arrow on the box opens it again", async ({
    page,
    breadcrumb,
    quickJump,
  }) => {
    await page.goto(routes.home());
    await breadcrumb.searchBox.focus();

    for (const key of ["Enter", "ArrowDown"]) {
      await page.keyboard.press("Escape");
      await expect(quickJump.dialog).toBeHidden();
      await page.keyboard.press(key);
      await expect(quickJump.input).toBeFocused();
    }
  });

  test("coming back to the window doesn't open it", async ({ page, breadcrumb, quickJump }) => {
    await page.goto(routes.home());
    await breadcrumb.searchBox.focus();
    await page.keyboard.press("Escape");
    await expect(quickJump.dialog).toBeHidden();

    // What leaving and returning to the window sends to the focused element.
    await breadcrumb.searchBox.dispatchEvent("focusout");
    await breadcrumb.searchBox.dispatchEvent("focusin");

    await expect(breadcrumb.searchBox).toBeFocused();
    await expect(quickJump.dialog).toBeHidden();
  });

  test("a result chosen from there opens and updates the breadcrumb", async ({
    page,
    hierarchy,
    breadcrumb,
    quickJump,
  }) => {
    const { shaft, vein, nugget } = hierarchy;
    await page.goto(routes.home());
    await breadcrumb.searchBox.click();
    await quickJump.input.fill(nugget.title);
    await quickJump.result("Nugget", nugget.title).click();

    await expect(page).toHaveURL(routes.nugget(shaft.id, vein.id, nugget.id));
    await expect(quickJump.dialog).toBeHidden();
    await breadcrumb.expectTrail([shaft.title, vein.title, nugget.title]);
  });
});
