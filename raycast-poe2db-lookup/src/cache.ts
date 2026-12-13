import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { refreshPoe2DbData } from "./poe2db-data";
import {
  prepareSearchIndexData,
  SEARCH_INDEX_CACHE_VERSION,
  type PreparedSearchIndexData,
} from "./search-index";
import type { NameRecord } from "./types";

const CACHE_FILE_NAME = "poe2db_names.json";
const SEARCH_INDEX_CACHE_FILE_NAME = "poe2db_search_index.json";
const DATA_RELEASE = "1.0";

export function getCachePath(supportPath: string): string {
  return path.join(supportPath, "cache", CACHE_FILE_NAME);
}

export function getSearchIndexCachePath(supportPath: string): string {
  return path.join(supportPath, "cache", SEARCH_INDEX_CACHE_FILE_NAME);
}

export async function loadCache(cachePath: string): Promise<NameRecord[]> {
  const text = await readFile(cachePath, "utf8");
  const records = JSON.parse(text) as unknown;
  if (!Array.isArray(records) || records.length === 0) {
    throw new Error("本地缓存为空。");
  }

  return records as NameRecord[];
}

export async function loadSearchIndexCache(
  cachePath: string,
): Promise<PreparedSearchIndexData> {
  const text = await readFile(cachePath, "utf8");
  const data = JSON.parse(text) as PreparedSearchIndexData;
  if (
    !data ||
    data.version !== SEARCH_INDEX_CACHE_VERSION ||
    !Array.isArray(data.records) ||
    !data.records.length ||
    !Array.isArray(data.searchRecords) ||
    data.records.length !== data.searchRecords.length
  ) {
    throw new Error("Unsupported PoE2DB search index cache.");
  }

  return data;
}

export async function saveCache(
  cachePath: string,
  records: NameRecord[],
): Promise<void> {
  await writeCache(cachePath, records);
}

export async function saveSearchIndexCache(
  cachePath: string,
  data: PreparedSearchIndexData,
): Promise<void> {
  await writeCache(cachePath, data);
}

async function writeCache(cachePath: string, data: unknown) {
  await mkdir(path.dirname(cachePath), { recursive: true });
  // Raycast 可能在窗口关闭时结束命令，写完整后再替换原文件。
  const temp = cachePath + "." + randomUUID() + ".tmp";
  try {
    await writeFile(temp, JSON.stringify(data), "utf8");
    await rename(temp, cachePath);
  } finally {
    await rm(temp, { force: true });
  }
}

export async function refreshAndSave(
  supportPath: string,
  fetchImpl: typeof fetch = fetch,
) {
  const records = await refreshPoe2DbData(fetchImpl);
  const data = prepareSearchIndexData(records);
  data.release = DATA_RELEASE;
  await saveCache(getCachePath(supportPath), records);
  await saveSearchIndexCache(getSearchIndexCachePath(supportPath), data);
  return data;
}

export async function loadSearchData(
  supportPath: string,
  onPrevious: (data: PreparedSearchIndexData) => void,
  fetchImpl: typeof fetch = fetch,
): Promise<PreparedSearchIndexData> {
  const index = await loadSearchIndexCache(
    getSearchIndexCachePath(supportPath),
  ).catch(() => null);
  if (index?.release === DATA_RELEASE) return index;

  // 旧版也有索引，不能只凭索引存在就永久沿用抢先体验版词库。
  if (index) {
    onPrevious(index);
  } else {
    const records = await loadCache(getCachePath(supportPath)).catch(
      () => null,
    );
    if (records) onPrevious(prepareSearchIndexData(records));
  }
  return refreshAndSave(supportPath, fetchImpl);
}
