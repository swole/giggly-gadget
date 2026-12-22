import { expiringImage, plateSrc } from "./images";

test("signed TikTok covers are treated as expiring; ordinary photos are kept", () => {
  expect(expiringImage("https://p16-common-sign.tiktokcdn.com/a.jpeg?x-expires=1")).toBe(true);
  expect(expiringImage("https://p16-sign.tiktokcdn-us.com/a.jpeg")).toBe(true);
  expect(expiringImage("https://images.pexels.com/photos/1/a.jpeg")).toBe(false);
  expect(expiringImage(null)).toBe(false);
  expect(expiringImage("not a url")).toBe(false);
});

test("plates ask for a square at twice their size", () => {
  const u = new URL(plateSrc("https://images.pexels.com/photos/1/a.jpeg", 60)!);
  expect([u.searchParams.get("w"), u.searchParams.get("h"), u.searchParams.get("fit")]).toEqual(["128", "128", "crop"]);
  expect(plateSrc(null, 60)).toBeNull();
});
