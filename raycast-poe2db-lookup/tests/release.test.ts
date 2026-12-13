import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import * as cache from "../src/cache";
import { mergeRecords, refreshPoe2DbData } from "../src/poe2db-data";
import { getOutputChoices } from "../src/output";
import { buildPoe2DbUrl } from "../src/poe2db-url";
import {
  createSearchIndexFromData,
  prepareSearchIndexData,
} from "../src/search-index";

const classes = [
  ["Duelist", "决斗者", "決鬥者"],
  ["Shadow", "暗影", "暗影刺客"],
  ["Knight", "骑士", "斷罪驍騎"],
  ["Master_at_Arms", "武器大师", "萬兵之主"],
  ["Assassin", "刺客", "刺客"],
  ["Infiltrator", "潜行者", "潛伏者"],
] as const;

const cn = classes.map(([value, label], i) => ({
  value,
  label,
  desc: i < 2 ? "角色" : "升华试炼",
}));
const tw = classes.slice(0, 2).map(([value, , label]) => ({ value, label }));
const us = classes.map(([value], i) => ({
  value,
  label: value.replaceAll("_", " "),
  desc: i < 2 ? "Character" : "Ascendancy",
}));

test("fills 1.0 translations only when the same value lacks a localized name", () => {
  const records = mergeRecords(
    [
      ...cn,
      { value: "Freezing_Trap", label: "冻结陷阱" },
      { value: "Crimson_Iron", label: "赤红之铁" },
      { value: "Scattered_Relics", label: "散落遗物" },
    ],
    [...tw, { value: "Weapon_Master", label: "武器大師" }],
    us,
  );
  for (const [value, , label] of classes)
    assert.equal(records.find((r) => r.value === value)?.twLabel, label);
  assert.equal(
    records.find((r) => r.value === "Freezing_Trap")?.twLabel,
    "急凍陷阱",
  );
  assert.equal(
    records.find((r) => r.value === "Crimson_Iron")?.twLabel,
    "腥紅鐵錠",
  );
  assert.equal(
    records.find((r) => r.value === "Scattered_Relics")?.twLabel,
    "散落的聖物",
  );
  const updated = mergeRecords(
    [],
    [{ value: "Knight", label: "新版譯名" }],
    us,
  );
  assert.equal(updated.find((r) => r.value === "Knight")?.twLabel, "新版譯名");
});

test("class searches surface both ascendancies without changing paste targets", () => {
  const records = mergeRecords(cn, tw, [
    ...us,
    { value: "Weapon_Master", label: "Weapon Master", desc: "Passive" },
  ]);
  const index = createSearchIndexFromData(
    JSON.parse(JSON.stringify(prepareSearchIndexData(records))),
  );
  for (const query of ["决斗者", "決鬥者", "Duelist", "jdz"])
    assert.deepEqual(
      index
        .search(query)
        .slice(0, 3)
        .map((r) => r.value),
      ["Duelist", "Knight", "Master_at_Arms"],
    );
  for (const query of ["暗影刺客", "Shadow", "暗影"])
    assert.deepEqual(
      index
        .search(query)
        .slice(0, 3)
        .map((r) => r.value),
      ["Shadow", "Assassin", "Infiltrator"],
    );
  assert.equal(index.search("刺客")[0]?.value, "Assassin");
  assert.equal(index.search("潜行者")[0]?.type, "暗影 · 升华");
  assert.equal(index.search("萬兵之主")[0]?.value, "Master_at_Arms");
  const master = index.search("武器大师")[0]!;
  assert.deepEqual(
    getOutputChoices(master).map((x) => x.text),
    ["武器大师", "萬兵之主", "Master at Arms", "Master_at_Arms"],
  );
  assert.equal(index.search("Weapon_Master")[0]?.value, "Weapon_Master");
});

test("exact ascendancy initials and official spellings outrank incidental matches", () => {
  const records = mergeRecords(cn, tw, [
    ...us,
    { value: "Pack", label: "Pack" },
    { value: "Master-at-Arms", label: "Master-at-Arms", desc: "Wiki" },
    { value: "Act_5", label: "Act 5: Oriath" },
    { value: "Act_6", label: "Act 6: ?  (Azmeri?)" },
  ]);
  const index = createSearchIndexFromData(prepareSearchIndexData(records));
  assert.equal(index.search("ck")[0]?.value, "Assassin");
  assert.equal(index.search("Master-at-Arms")[0]?.value, "Master_at_Arms");
  assert.equal(index.search("第五章")[0]?.value, "Act_5");
  assert.equal(index.search("第6章")[0]?.value, "Act_6");
  assert.equal(index.search("第六章")[0]?.usLabel, "Act 6");
});

test("PoE2DB links preserve encoded punctuation in boss and passive slugs", () => {
  assert.equal(
    buildPoe2DbUrl("tw", "Weapon_Mastery%3A_Bombardment"),
    "https://poe2db.tw/tw/Weapon_Mastery%3A_Bombardment",
  );
  assert.equal(
    buildPoe2DbUrl("us", "Odyg%2C_the_Watch_Sergeant"),
    "https://poe2db.tw/us/Odyg%2C_the_Watch_Sergeant",
  );
  assert.equal(
    buildPoe2DbUrl("cn", "A #?%"),
    "https://poe2db.tw/cn/A%20%23%3F%25",
  );
});

function source(english = us): typeof fetch {
  const files: Record<string, unknown> = { cn, tw, us: english };
  return async (input) => {
    const path = new URL(String(input)).pathname;
    if (path === "/cn/")
      return new Response(
        '<script src="//cdn.poe2db.tw/js/poedb_header.123.js"></script>',
      );
    if (path.endsWith(".js"))
      return Response.json(
        Object.fromEntries(
          Object.keys(files).map((l) => [
            "autocompletecb_" + l + ".json",
            "autocompletecb_" + l + ".123.json",
          ]),
        ),
      );
    return Response.json(files[path.split("_")[1]!.split(".")[0]!] ?? []);
  };
}

test("refresh includes missing 1.0 areas and items but rejects pre-release data", async () => {
  const records = await refreshPoe2DbData(source());
  assert.equal(
    records.find((r) => r.value === "Oriath_Harbour")?.cnLabel,
    "奥瑞亚港口",
  );
  assert.equal(
    records.find((r) => r.value === "All_That_Remains")?.twLabel,
    "留存之境",
  );
  assert.equal(
    records.find((r) => r.value === "Legacy_of_Aegis_Aurora")?.usLabel,
    "Legacy of Aegis Aurora",
  );
  await assert.rejects(refreshPoe2DbData(source(us.slice(0, 2))), /1\.0/);
});

test("upgrade shows the old index first, preserves it offline and reuses the updated index", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "poe2db-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = cache.getSearchIndexCachePath(dir);
  const old = prepareSearchIndexData(
    mergeRecords(cn.slice(0, 2), tw, us.slice(0, 2)),
  );
  await cache.saveSearchIndexCache(path, old);
  const offline = async () => {
    throw new Error("offline");
  };
  const counts: number[] = [];
  const show = (data: typeof old) => counts.push(data.records.length);
  await assert.rejects(cache.loadSearchData(dir, show, offline), /offline/);
  assert.deepEqual(counts, [2]);
  assert.deepEqual(JSON.parse(await readFile(path, "utf8")), old);
  const fresh = await cache.loadSearchData(dir, show, source());
  assert.deepEqual(counts, [2, 2]);
  assert.equal(
    createSearchIndexFromData(fresh).search("斷罪驍騎")[0]?.value,
    "Knight",
  );
  assert.deepEqual(await cache.loadSearchData(dir, show, offline), fresh);
  assert.deepEqual(counts, [2, 2]);
  await writeFile(path, "{");
  await cache.loadSearchData(dir, show, source());
  assert.equal(counts.at(-1), fresh.records.length);
});
