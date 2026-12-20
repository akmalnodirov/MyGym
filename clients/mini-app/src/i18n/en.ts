/**
 * The English catalogue. It defines the key set: `uz.ts` and `ru.ts` are typed `Messages`, so a
 * missing or extra key there fails the build. Messages that take values are functions, so each
 * language owns its own word order and plural rules.
 */
export const en = {
  app: {
    name: "MyGym",
  },
  common: {
    loading: "Loading",
    tryAgain: "Try again",
    reload: "Reload",
    somethingWentWrong: "Something went wrong. Try again.",
  },
  errorScreen: {
    title: "Something broke on this screen.",
    body: "Your logged sets are saved.",
  },
  launch: {
    notInTelegram: "This app has to run inside Telegram.",
    openFromBot: "Open MyGym from the bot in Telegram.",
    signingIn: "Signing in",
    cannotReach: "Could not reach MyGym. Check your connection and try again.",
  },
};

export type Messages = typeof en;
