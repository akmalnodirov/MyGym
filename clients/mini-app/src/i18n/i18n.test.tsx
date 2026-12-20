import { describe, expect, it, beforeEach, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { en } from "./en";
import { uz } from "./uz";
import { ru } from "./ru";
import { plural } from "./plural";
import { I18nProvider, useT } from "./I18nProvider";
import { STORAGE_KEY, isUnsynced } from "./languageStore";

/** Every leaf of a catalogue, as [path, value]. */
function leaves(node: object, path = ""): [string, unknown][] {
  return Object.entries(node).flatMap(([key, value]) =>
    typeof value === "object" && value !== null
      ? leaves(value as object, `${path}${key}.`)
      : [[`${path}${key}`, value] as [string, unknown]],
  );
}

function sample(value: unknown): unknown {
  // Sample arguments cover every message function in the catalogues: counts, names and labels.
  return typeof value === "function" ? (value as (...args: unknown[]) => unknown)(3, "x", "y") : value;
}

const wrapper = ({ children }: { children: ReactNode }) => <I18nProvider>{children}</I18nProvider>;

describe("catalogues", () => {
  it("every catalogue has exactly the English keys, none empty", () => {
    const keys = leaves(en).map(([k]) => k).sort();
    for (const catalogue of [uz, ru]) {
      expect(leaves(catalogue).map(([k]) => k).sort()).toEqual(keys);
    }
    for (const catalogue of [en, uz, ru]) {
      for (const [key, value] of leaves(catalogue)) {
        const text = sample(value);
        expect(typeof text, key).toBe("string");
        expect((text as string).trim(), key).not.toBe("");
      }
    }
  });
});

describe("plural", () => {
  it("Russian plurals: 1 → one, 2 → few, 5 → many, 21 → one", () => {
    const forms = { one: "тренировка", few: "тренировки", many: "тренировок", other: "тренировки" };
    expect(plural("ru", 1, forms)).toBe("тренировка");
    expect(plural("ru", 2, forms)).toBe("тренировки");
    expect(plural("ru", 5, forms)).toBe("тренировок");
    expect(plural("ru", 21, forms)).toBe("тренировка");
  });

  it("falls back to other when a form is missing", () => {
    expect(plural("en", 1, { other: "workouts" })).toBe("workouts");
  });
});

describe("I18nProvider", () => {
  beforeEach(() => localStorage.clear());

  it("starts in Uzbek with nothing stored", () => {
    const { result } = renderHook(() => useT(), { wrapper });
    expect(result.current.locale).toBe("uz");
    expect(result.current.t).toBe(uz);
  });

  it("starts in the stored language otherwise", () => {
    localStorage.setItem(STORAGE_KEY, "ru");
    const { result } = renderHook(() => useT(), { wrapper });
    expect(result.current.locale).toBe("ru");
  });

  it("ignores a stored value that is not a language", () => {
    localStorage.setItem(STORAGE_KEY, "fr");
    const { result } = renderHook(() => useT(), { wrapper });
    expect(result.current.locale).toBe("uz");
  });

  it("setLocale switches the catalogue, stores it, and records whether it is synced", () => {
    const { result } = renderHook(() => useT(), { wrapper });
    act(() => result.current.setLocale("en", { unsynced: true }));
    expect(result.current.t).toBe(en);
    expect(localStorage.getItem(STORAGE_KEY)).toBe("en");
    expect(isUnsynced()).toBe(true);
    expect(document.documentElement.lang).toBe("en");
  });

  it("a storage that throws falls back to Uzbek without crashing", () => {
    const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("denied");
    });
    try {
      const { result } = renderHook(() => useT(), { wrapper });
      expect(result.current.locale).toBe("uz");
      act(() => result.current.setLocale("ru", { unsynced: false }));
      expect(result.current.locale).toBe("ru");
    } finally {
      spy.mockRestore();
      set.mockRestore();
    }
  });
});
