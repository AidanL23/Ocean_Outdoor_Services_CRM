import { describe, expect, it } from "vitest";
import { mailtoHref, mapHref, telHref } from "./links";

describe("telHref", () => {
  it("links a plain number with only its digits", () => {
    expect(telHref("(555) 555-0142")).toBe("tel:5555550142");
    expect(telHref("555.555.0142")).toBe("tel:5555550142");
    expect(telHref("+1 555 555 0142")).toBe("tel:+15555550142");
  });

  it("doesn't link an extension, two numbers or a note", () => {
    expect(telHref("555-123-4567 ext 12")).toBeNull();
    expect(telHref("555-123-4567 x12")).toBeNull();
    expect(telHref("555.111.2222 / 555.333.4444")).toBeNull();
    expect(telHref("n/a")).toBeNull();
    expect(telHref("")).toBeNull();
  });

  it("doesn't link too few or too many digits", () => {
    expect(telHref("555-01")).toBeNull();
    expect(telHref("5551112222 5553334444")).toBeNull();
  });

  it("doesn't link two short numbers run together or a + in the middle", () => {
    expect(telHref("555-1234 555-5678")).toBeNull();
    expect(telHref("555+1234567")).toBeNull();
  });
});

describe("mailtoHref", () => {
  it("links a single address", () => {
    expect(mailtoHref("jordan.avery@example.com")).toBe("mailto:jordan.avery@example.com");
    expect(mailtoHref(" a+b@x.co.uk ")).toBe("mailto:a+b@x.co.uk");
  });

  it("doesn't link two addresses, extra mailto fields or a note", () => {
    expect(mailtoHref("a@x.com / b@y.com")).toBeNull();
    expect(mailtoHref("a@x.com, b@y.com")).toBeNull();
    expect(mailtoHref("bob@x.com?subject=hi")).toBeNull();
    expect(mailtoHref("bob@x.com%0ABcc:eve@y.com")).toBeNull();
    expect(mailtoHref("bob@x.com&cc=eve@y.com")).toBeNull();
    expect(mailtoHref("bob@x.com#top")).toBeNull();
    expect(mailtoHref("ask his wife")).toBeNull();
    expect(mailtoHref("bob@localhost")).toBeNull();
  });
});

describe("mapHref", () => {
  it("searches the map for the whole address", () => {
    expect(mapHref(" 48 Maple Hollow Rd #2, Fairview ")).toBe(
      "https://www.google.com/maps/search/?api=1&query=48%20Maple%20Hollow%20Rd%20%232%2C%20Fairview"
    );
  });

  it("doesn't link a blank address", () => {
    expect(mapHref("  ")).toBeNull();
  });
});
