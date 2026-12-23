export interface TwentySessionLifecycleOptions {
  readonly onClearCredentials?: () => Promise<void> | void;
  readonly resetRenderer: () => void;
}

export interface TwentySessionLifecycleController {
  readonly onSessionInvalidated: () => void;
}

export function createTwentySessionLifecycleHandlers(
  options: TwentySessionLifecycleOptions,
): TwentySessionLifecycleController {
  return {
    onSessionInvalidated(): void {
      void Promise.resolve(options.onClearCredentials?.()).finally(() => {
        options.resetRenderer();
      });
    },
  };
}
