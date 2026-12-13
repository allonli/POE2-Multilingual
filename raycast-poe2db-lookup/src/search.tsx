import {
  Action,
  ActionPanel,
  Color,
  environment,
  getPreferenceValues,
  getSelectedText,
  Icon,
  List,
  showToast,
  Toast,
} from "@raycast/api";
import { useEffect, useMemo, useState } from "react";

import { loadSearchData, refreshAndSave } from "./cache";
import { getOutputChoices } from "./output";
import {
  shouldReadSelectedText,
  type SelectedTextPreferences,
} from "./selected-text";
import { createSearchIndexFromData, type SearchIndex } from "./search-index";
import type { NameRecord } from "./types";

export default function Command() {
  const [searchText, setSearchText] = useState("");
  const [index, setIndex] = useState<SearchIndex | null>(null);
  const [status, setStatus] = useState("正在加载 PoE2DB 数据...");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const preferences = useMemo(
    () => getPreferenceValues<SelectedTextPreferences>(),
    [],
  );
  const results = useMemo(
    () => index?.search(searchText) ?? [],
    [index, searchText],
  );

  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      let usingPrevious = false;
      try {
        if (shouldReadSelectedText(preferences)) {
          const selectedText = await readSelectedText();
          if (!cancelled && selectedText) {
            setSearchText(selectedText);
          }
        }

        const data = await loadSearchData(
          environment.supportPath,
          (previous) => {
            if (cancelled) return;
            usingPrevious = true;
            setIndex(createSearchIndexFromData(previous));
            setStatus("正在更新至 PoE2 1.0，当前可搜索旧词库");
          },
        );
        if (cancelled) {
          return;
        }

        setIndex(createSearchIndexFromData(data));
        setStatus(`PoE2 1.0 · ${data.records.length.toLocaleString()} 条记录`);
      } catch (unknownError) {
        if (!cancelled) {
          const message = errorMessage(unknownError);
          if (!usingPrevious) setError(message);
          setStatus(
            usingPrevious
              ? "更新失败，仍在使用原词库，可重新刷新"
              : `错误：${message}`,
          );
          await showToast({
            style: Toast.Style.Failure,
            title: usingPrevious
              ? "PoE2DB 更新失败，已保留原词库"
              : "PoE2DB 数据加载失败",
            message,
          });
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void initialize();
    return () => {
      cancelled = true;
    };
  }, [preferences]);

  async function refreshData() {
    if (isLoading) return;
    setIsLoading(true);
    setError(null);
    const toast = await showToast({
      style: Toast.Style.Animated,
      title: "正在刷新 PoE2DB 数据...",
    });
    try {
      const data = await refreshAndSave(environment.supportPath);
      setIndex(createSearchIndexFromData(data));
      setStatus(
        `刷新完成：${data.records.length.toLocaleString()} 条 PoE2DB 记录`,
      );
      toast.style = Toast.Style.Success;
      toast.title = "PoE2DB 数据已刷新";
      toast.message = `${data.records.length.toLocaleString()} 条记录`;
    } catch (unknownError) {
      const message = errorMessage(unknownError);
      setStatus("刷新失败，仍在使用原词库");
      toast.style = Toast.Style.Failure;
      toast.title = "PoE2DB 数据刷新失败";
      toast.message = message;
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <List
      isLoading={isLoading}
      filtering={false}
      navigationTitle="PoE2DB Lookup"
      searchBarPlaceholder="搜索简中、繁中、英文、value 或拼音"
      searchText={searchText}
      onSearchTextChange={setSearchText}
    >
      <List.Section title={status}>
        {error ? (
          <List.Item
            title="数据不可用"
            subtitle={error}
            icon={{ source: Icon.Warning, tintColor: Color.Red }}
          />
        ) : null}
        {results.map((record) => (
          <RecordItem
            key={record.value}
            record={record}
            onRefresh={refreshData}
          />
        ))}
      </List.Section>
    </List>
  );
}

function RecordItem({
  record,
  onRefresh,
}: {
  record: NameRecord;
  onRefresh: () => Promise<void>;
}) {
  return (
    <List.Item
      title={record.cnLabel}
      subtitle={record.usLabel}
      accessories={[
        { text: record.twLabel },
        record.type
          ? { tag: { value: record.type, color: Color.SecondaryText } }
          : { text: record.className },
      ]}
      actions={<RecordActions record={record} onRefresh={onRefresh} />}
    />
  );
}

function RecordActions({
  record,
  onRefresh,
}: {
  record: NameRecord;
  onRefresh: () => Promise<void>;
}) {
  const choices = getOutputChoices(record);
  return (
    <ActionPanel title={record.usLabel}>
      <ActionPanel.Submenu title="粘贴为…" icon={Icon.TextCursor}>
        {choices.map((choice) => (
          <Action.Paste
            key={choice.label}
            title={`粘贴${choice.label}`}
            content={choice.text}
          />
        ))}
      </ActionPanel.Submenu>
      <ActionPanel.Submenu title="复制为…" icon={Icon.Clipboard}>
        {choices.map((choice) => (
          <Action.CopyToClipboard
            key={choice.label}
            title={`复制${choice.label}`}
            content={choice.text}
          />
        ))}
      </ActionPanel.Submenu>
      <ActionPanel.Submenu title="打开 PoE2DB 页面…" icon={Icon.Globe}>
        {choices.map((choice) => (
          <Action.OpenInBrowser
            key={choice.label}
            title={`打开${choice.label}页面`}
            url={choice.url}
          />
        ))}
      </ActionPanel.Submenu>
      <Action
        title="刷新 PoE2DB 数据"
        icon={Icon.ArrowClockwise}
        onAction={onRefresh}
      />
    </ActionPanel>
  );
}

async function readSelectedText(): Promise<string> {
  try {
    return (await getSelectedText()).trim();
  } catch {
    return "";
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
