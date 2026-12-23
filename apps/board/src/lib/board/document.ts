import type { WidgetType } from "../variant";
import type { BoardThemeMode, PortableBoardDocumentV1, WidgetInstance } from "./types";

/** Copies plain board data. Works on reactive state, unlike `structuredClone`. */
function copyPlain<T>(value: T): T {
  if (Array.isArray(value)) return value.map(copyPlain) as T;
  if (value === null || typeof value !== "object") return value;

  return Object.fromEntries(
    Object.entries(value).map(([key, field]) => [key, copyPlain(field)]),
  ) as T;
}

export function cloneWidgetInstance(widget: WidgetInstance): WidgetInstance {
  return copyPlain(widget);
}

export function cloneWidgetInstances(widgets: WidgetInstance[]): WidgetInstance[] {
  return widgets.map(cloneWidgetInstance);
}

export function createPortableBoardDocument(input: {
  theme: BoardThemeMode;
  showGrid: boolean;
  snapToGrid: boolean;
  defaultLayout: boolean;
  widgets: WidgetInstance[];
  meta?: PortableBoardDocumentV1["meta"];
}): PortableBoardDocumentV1 {
  return {
    version: 1,
    board: {
      darkMode: input.theme === "dark",
      showGrid: input.showGrid,
      snapToGrid: input.snapToGrid,
      defaultLayout: input.defaultLayout,
    },
    widgets: cloneWidgetInstances(input.widgets),
    meta: input.meta,
  };
}

export function isPortableBoardDocumentV1(value: unknown): value is PortableBoardDocumentV1 {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Partial<PortableBoardDocumentV1>;

  return (
    candidate.version === 1 &&
    !!candidate.board &&
    typeof candidate.board === "object" &&
    Array.isArray(candidate.widgets)
  );
}

export function getMissingWidgetTypes(
  document: PortableBoardDocumentV1,
  enabledWidgetTypes: WidgetType[],
): WidgetType[] {
  const enabled = new Set(enabledWidgetTypes);

  return [...new Set(document.widgets.map((widget) => widget?.type))].filter(
    (type) => typeof type === "string" && !enabled.has(type),
  );
}
