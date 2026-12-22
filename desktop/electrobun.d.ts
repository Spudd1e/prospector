// The part of Electrobun's main-process API the shell uses. The real SDK is downloaded by the
// Electrobun CLI on first use, and the type check has to pass without it.
declare module "electrobun/main" {
  // Setting `response` to `{ allow: false }` stops what the event is about.
  type VetoEvent = { response: { allow: boolean } };

  export class BrowserWindow {
    constructor(options: {
      title: string;
      url: string;
      preload?: string;
      frame: { x: number; y: number; width: number; height: number };
    });
    on(name: "will-close", handler: (event: VetoEvent) => void): void;
    webview: {
      executeJavascript(js: string): void;
      // `window.__electrobunSendToHost(message)` in the page arrives as `data.detail`.
      on(name: "host-message", handler: (event: { data: { detail: unknown } }) => void): void;
    };
  }
  export const Utils: {
    paths: { userData: string };
    quit(): void;
    showMessageBox(options: {
      type: "warning";
      title: string;
      message: string;
      buttons: string[];
      defaultId: number;
      cancelId: number;
    }): Promise<{ response: number }>;
  };
  const Electrobun: {
    events: { on(name: "before-quit", handler: (event: VetoEvent) => void): void };
  };
  export default Electrobun;
}
