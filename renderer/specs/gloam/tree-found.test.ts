import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { foundPoints } from "@/web/gloam/tree-found";
import { openTree, type RawTree, startOf } from "@/web/gloam/tree";
import { newTree, pathTo, takePoint } from "@/web/gloam/tree-edit";

const data = openTree(
  JSON.parse(
    fs.readFileSync(
      path.join(__dirname, "../../public/data/gloam/passive-tree.json"),
      "utf8",
    ),
  ) as RawTree,
);
const named = (name: string) =>
  [...data.nodes.values()].find((n) => n.name === name)!.id;
const near = [...data.nodes.values()].filter((n) => n.kind === "n");

describe("points found on the tree", () => {
  const empty = newTree(data, "Shadow", "Assassin")!;
  it("puts yours first and then the nearest, with the way there", () => {
    expect(startOf(data, "Shadow")).toBeTruthy();
    const ids = [named("Mindful Awareness"), named("Resolute Technique")];
    const { list, more } = foundPoints(data, ids, empty);
    expect(more).toBe(0);
    expect(list.map((p) => p.id)).toEqual(ids);
    expect(list[0].path).toEqual(pathTo(data, empty, ids[0], 0));
    const took = takePoint(data, empty, ids[1], 0);
    expect(foundPoints(data, ids, took!).list[0]).toMatchObject({
      id: ids[1],
      mine: true,
      path: [],
    });
  });
  it("counts what doesn't fit in the list, and skips other ascendancies", () => {
    const all = near.map((n) => n.id);
    const { list, more } = foundPoints(data, all, empty, 3);
    expect(list).toHaveLength(3);
    expect(more).toBeGreaterThan(300);
    const other = near.find(
      (n) => n.ascendancy && n.ascendancy !== "Assassin",
    )!;
    expect(foundPoints(data, [other.id], empty).list).toEqual([]);
  });
});
