import { describe, expect, it } from "vitest";
import { readNews, yoursIn } from "@/web/gloam/hotfix";

const row = (id: number, title: string, date: string, body: string) =>
  `<tr><td><button data-bs-target='#post${id}'>+</button> <td><a target='_blank' href='https://pathofexile2.com/community/post/${id}'>${title}</a> <td><a href='https://x/y' target='_blank'>GGG</a> <td>${date}</tr><tr class='collapse' id='post${id}'><td colspan='5'>${body}</tr>`;
const page = [
  row(
    3,
    "1.0.1 Hotfix 10",
    "01/02",
    "1.0.1 Hotfix 10\n\nEclipse now isn&#039;t cancelled by a loading screen.\n\nFixed an instance crash.\n\n",
  ),
  row(2, "A Mystery Box", "12/25", "Buy it"),
  row(1, "1.0.1 Patch Notes", "12/24", "One &amp; two"),
].join("");

describe("GGG's notes", () => {
  it("reads patches and hotfixes, and finds the year", () => {
    const notes = readNews(page, Date.parse("2027-01-02T05:00Z"));
    expect(notes).toEqual([
      {
        id: 3,
        title: "1.0.1 Hotfix 10",
        day: "2027-01-02",
        link: "https://pathofexile2.com/community/post/3",
        lines: [
          "Eclipse now isn't cancelled by a loading screen.",
          "Fixed an instance crash.",
        ],
      },
      expect.objectContaining({ day: "2026-12-24", lines: ["One & two"] }),
    ]);
    expect([
      ...yoursIn(notes[0], [{ group: "Your skills", word: "Eclipse" }]),
    ]).toEqual(["Eclipse now isn't cancelled by a loading screen."]);
  });
  it("finds nothing on a page that looks different", () => {
    expect(readNews("<html>Just a moment</html>", 0)).toEqual([]);
  });
});
