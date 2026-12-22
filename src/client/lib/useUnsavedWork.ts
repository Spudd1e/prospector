import { useEffect, useRef } from "react";
import { registerUnsavedWork } from "./unsavedWork";

// For a form with a Save button: `hasUnsaved` is asked when the app is about to close.
export function useUnsavedWork(hasUnsaved: () => boolean) {
  const latest = useRef(hasUnsaved);
  latest.current = hasUnsaved;
  useEffect(() => registerUnsavedWork({ hasUnsaved: () => latest.current() }), []);
}
