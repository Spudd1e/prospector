import { describe, expect, test } from "bun:test";
import { linkParts, skipHidden } from "./livePreview";

describe("skipHidden", () => {
  const hidden = [
    { from: 0, to: 2 },
    { from: 2, to: 3 },
    { from: 8, to: 10 },
  ];

  test("steps over chained hidden spans in either direction", () => {
    expect(skipHidden(hidden, 0, 1)).toBe(3);
    expect(skipHidden(hidden, 3, -1)).toBe(0);
    expect(skipHidden(hidden, 10, -1)).toBe(8);
    expect(skipHidden(hidden, 8, 1)).toBe(10);
  });

  test("stays put when no hidden span touches that side", () => {
    expect(skipHidden(hidden, 5, 1)).toBe(5);
    expect(skipHidden(hidden, 0, -1)).toBe(0);
    expect(skipHidden(hidden, 8, -1)).toBe(8);
  });
});

// `[text](url)` at offset 0: marks at [ ] ( )
const open = { from: 0, to: 1 };
const close = { from: 5, to: 6 };
const marks = [open, close, { from: 6, to: 7 }, { from: 10, to: 11 }];

describe("linkParts", () => {
  test("splits an inline link into styled text and two hidden spans", () => {
    expect(linkParts(0, 11, marks)).toEqual({
      text: { from: 1, to: 5 },
      hidden: [
        { from: 0, to: 1 },
        { from: 5, to: 11 },
      ],
    });
  });

  test("leaves reference links and empty text alone", () => {
    expect(linkParts(0, 11, [open, close])).toBeNull();
    expect(
      linkParts(0, 11, [open, close, { from: 8, to: 9 }, { from: 10, to: 11 }]),
    ).toBeNull();
    expect(
      linkParts(0, 7, [
        { from: 0, to: 1 },
        { from: 1, to: 2 },
        { from: 2, to: 3 },
        { from: 6, to: 7 },
      ]),
    ).toBeNull();
  });
});
