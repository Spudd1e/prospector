// Holds a close or quit until the page says nothing would be lost. Kept apart from Electrobun so it
// can be tested.

type Options = {
  // Runs the page's check; it answers with `answer`.
  askPage: () => void;
  // For a page that doesn't answer: whether to close regardless.
  confirmUnresponsive: () => Promise<boolean>;
  // What has to finish before the app may exit, and then the exit.
  stop: () => Promise<void>;
  quit: () => void;
  // How long the page has to say it has the request.
  answerMs?: number;
};

export function createCloseGuard({
  askPage,
  confirmUnresponsive,
  stop,
  quit,
  answerMs = 3000,
}: Options) {
  let approved = false;
  let stopped = false;
  let prompting = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const waitNoMore = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  const approve = () => {
    if (approved) return;
    approved = true;
    waitNoMore();
    void stop()
      .catch((error) => console.error("Stopping the server failed:", error))
      .then(() => {
        stopped = true;
        quit();
      });
  };
  const unanswered = async () => {
    timer = undefined;
    prompting = true;
    const closeAnyway = await confirmUnresponsive();
    prompting = false;
    if (closeAnyway) approve();
  };

  return {
    /** Whether a close or quit may happen now. If not, the page is asked about it. */
    allow(): boolean {
      // A second quit while stopping waits, so the database is closed first.
      if (approved) return stopped;
      if (!prompting) {
        waitNoMore();
        timer = setTimeout(unanswered, answerMs);
        askPage();
      }
      return false;
    },
    /** What the page said. */
    answer(answer: unknown) {
      if (answer === "asked" || answer === "stay") waitNoMore();
      else if (answer === "close") approve();
    },
  };
}
