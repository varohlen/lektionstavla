import { widgetDefinitions } from "../board/definitions";
import type { AppVariantConfig, VariantWidgetConfig, WidgetType } from "./types";

const widgets = Object.fromEntries(
  Object.entries(widgetDefinitions).map(([type, definition]) => [
    type,
    {
      label: definition.label,
      readiness: { status: definition.status ?? "ready", note: definition.note },
      enabled: true,
      defaultLayout: definition.defaultLayout,
      initialState: definition.initialState,
    } satisfies VariantWidgetConfig,
  ]),
) as Record<WidgetType, VariantWidgetConfig>;

export const coreConfig: AppVariantConfig = {
  widgets,
  initialBoard: { widgets: ["logo", "date", "digital"] },
};
