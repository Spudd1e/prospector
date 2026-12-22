import { Facet } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { nuggetPagePath } from "@/types/links";
import { scrollToHeading } from "./headings";
import { isOpenableUrl } from "./linkMarkdown";

// How the editor moves to another page of the app; supplied by whoever mounts it.
type OpenAppPage = (path: string, view: EditorView) => void;
export const openAppPage = Facet.define<OpenAppPage, OpenAppPage | null>({
  combine: (values) => values[0] ?? null,
});

// `#slug`: a heading of the document the link is in.
const isOwnHeading = (url: string) => /^#./.test(url.trim());

export const canFollow = (url: string) =>
  isOwnHeading(url) || nuggetPagePath(url) !== null || isOpenableUrl(url);

// A heading of this document is scrolled to, a Nugget page opens in the app (at its heading, if the
// link names one), and other web and mail links open in a new tab.
export function followLink(view: EditorView, url: string) {
  const target = url.trim();
  if (isOwnHeading(target)) return scrollToHeading(view, target.slice(1));
  const path = nuggetPagePath(target);
  if (path) {
    const at = target.indexOf("#");
    view.state.facet(openAppPage)?.(at < 0 ? path : path + target.slice(at), view);
  } else if (isOpenableUrl(target)) window.open(target, "_blank", "noopener");
}
