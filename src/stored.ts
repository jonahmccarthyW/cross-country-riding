// Things saved on this device. If storage is unavailable they last this visit only.
export interface Stored<T> {
  load: () => T;
  save: (value: T) => void;
}

function saved<T>(key: string, read: (text: string | null) => T, write: (value: T) => string, where: () => Storage = () => localStorage): Stored<T> {
  return {
    load() {
      try {
        return read(where().getItem(key));
      } catch {
        return read(null);
      }
    },
    save(value) {
      try {
        where().setItem(key, write(value));
      } catch {
        // storage unavailable
      }
    },
  };
}

/** A choice between a few options. The first option is the default, unless it says. */
export function stored<T extends string>(key: string, options: readonly [T, ...T[]], usual: T = options[0]): Stored<T> {
  return saved(key, (text) => options.find((o) => o === text) ?? usual, (value) => value);
}

/** Anything else, as JSON. `clamp` makes a valid value from whatever was saved (null if nothing was). */
export function storedJson<T>(key: string, clamp: (raw: unknown) => T, where?: () => Storage): Stored<T> {
  return saved(key, (text) => clamp(text === null ? null : JSON.parse(text)), (value) => JSON.stringify(value), where);
}
