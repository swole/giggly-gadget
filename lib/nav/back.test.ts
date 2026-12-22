import { canGoBack } from "./back";

const ORIGIN = "https://app.test";
function phone(o: { at: string; opened: string; length: number; referrer?: string; navigation?: { canGoBack: boolean } }) {
  Object.assign(globalThis, {
    window: { history: { length: o.length }, location: { origin: ORIGIN, pathname: o.at }, navigation: o.navigation },
    document: { referrer: o.referrer ?? "" },
  });
  jest.spyOn(performance, "getEntriesByType").mockReturnValue([{ name: ORIGIN + o.opened } as PerformanceEntry]);
}

describe("canGoBack", () => {
  test("the browser's own answer wins", () => {
    phone({ at: "/recipes/1", opened: "/", length: 9, navigation: { canGoBack: false } });
    expect(canGoBack()).toBe(false);
  });
  test("an older phone: from the home screen, one step in", () => {
    phone({ at: "/recipes/1/cook", opened: "/", length: 2 });
    expect(canGoBack()).toBe(true);
  });
  test("an older phone: a recipe opened from a chat, after other sites in the same tab", () => {
    phone({ at: "/recipes/1", opened: "/recipes/1?as=helper", length: 6, referrer: "https://chat.test/" });
    expect(canGoBack()).toBe(false);
  });
  test("a fresh tab has nothing behind it", () => {
    phone({ at: "/recipes/1", opened: "/", length: 1 });
    expect(canGoBack()).toBe(false);
  });
});
