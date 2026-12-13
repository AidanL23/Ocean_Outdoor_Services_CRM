import { describe, expect, it } from "vitest";
import { clientsHref, matchClient, type SearchableClient } from "./search";

const jordan: SearchableClient = {
  name: "Jordan Avery",
  phone: "(555) 555-0142",
  email: "jordan.avery@example.com",
  addresses: ["9 Birch Court, Fairview", "48 Maple Hollow Rd, Fairview"],
};
const bare: SearchableClient = { name: "Sam Okafor", phone: null, email: null, addresses: [] };
const matches = (search: string, client = jordan) => matchClient(client, search).matches;

describe("matchClient", () => {
  it.each(["", "   "])("a blank search %j matches everyone", (search) => {
    expect(matchClient(bare, search)).toEqual({ matches: true, address: null });
  });

  it.each(["avery", "JORDAN", "jordan  avery", " dan av ", "avery@example", "5550142", "555-0142", "(555) 555", "+1 555 555 0142"])(
    "finds a client by %j",
    (search) => {
      expect(matchClient(jordan, search)).toEqual({ matches: true, address: null });
    }
  );

  it("finds a client by any property's address, and says which", () => {
    expect(matchClient(jordan, "maple")).toEqual({ matches: true, address: "48 Maple Hollow Rd, Fairview" });
  });

  it("finds a phone number saved with a leading 1", () => {
    expect(matches("555 555 0142", { ...jordan, phone: "1-555-555-0142" })).toBe(true);
  });

  it("doesn't look up the digits in an address, or only one or two digits, as a phone number", () => {
    expect(matches("555 Oak")).toBe(false);
    expect(matches("42")).toBe(false);
    expect(matches("014")).toBe(true);
  });

  it("doesn't match what isn't there, or a client with nothing but a name", () => {
    expect(matchClient(jordan, "xyz")).toEqual({ matches: false, address: null });
    expect(matches("maple", bare)).toBe(false);
    expect(matches("555", bare)).toBe(false);
  });
});

describe("clientsHref", () => {
  it("leaves out the defaults", () => {
    expect(clientsHref({ q: "", status: null, type: null, sort: "name" })).toBe("/clients");
  });

  it("keeps the search, filters and sort, encoded", () => {
    expect(clientsHref({ q: "Tom & Co", status: "active", type: "t1", sort: "-last_contact" })).toBe(
      "/clients?q=Tom+%26+Co&status=active&type=t1&sort=-last_contact"
    );
  });
});
