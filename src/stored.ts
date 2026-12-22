/** A choice between a few options, saved on this device. The first option is the default. */
export function stored<T extends string>(key: string, options: readonly [T, ...T[]]): { load: () => T; save: (value: T) => void } {
  return {
    load() {
      try {
        const v = localStorage.getItem(key);
        return options.find((o) => o === v) ?? options[0];
      } catch {
        return options[0];
      }
    },
    save(value) {
      try {
        localStorage.setItem(key, value);
      } catch {
        // storage unavailable: the choice lasts this visit only
      }
    },
  };
}
