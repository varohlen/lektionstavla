import type {
  BodyTextFontVariant,
  TextWidgetBackgroundVariant,
  TextWidgetColorVariant,
  TextWidgetFontVariant,
} from "../theme";
import type { WidgetType } from "../variant";

export type BoardThemeMode = "light" | "dark";

export type TrelsonPins = {
  start: string;
  resume: string;
  submit: string;
  close: string;
};

export type BoardSize = { width: number; height: number };

export type ScheduleRow = { time: string; text: string };

export const TRAFFIC_LIGHT_COLORS = ["red", "yellow", "green"] as const;
export type TrafficLightColor = (typeof TRAFFIC_LIGHT_COLORS)[number];

export type GroupMode = "count" | "size";

export type WidgetInstance = {
  id: string;
  type: WidgetType;
  /**
   * Size of the board that `x`, `y`, `w`, `h` and `scaleH` refer to. Missing in
   * documents from older builds, which only stored plain pixels.
   */
  boardSize?: BoardSize;
  x: number;
  y: number;
  w: number;
  h: number;
  scaleH?: number;
  z: number;
  textValue?: string;
  textFont?: TextWidgetFontVariant;
  bodyTextFont?: BodyTextFontVariant;
  textBackground?: TextWidgetBackgroundVariant;
  textColor?: TextWidgetColorVariant;
  /** Zoom of the body text at `boardSize`. */
  textScale?: number;
  timerDuration?: number;
  timerRemaining?: number;
  timerRunning?: boolean;
  /** Epoch ms the countdown reaches zero. Only set while running. */
  timerEndsAt?: number | null;
  lessonTimerDurationMinutes?: number;
  lessonTimerRemaining?: number;
  lessonTimerRunning?: boolean;
  /** Epoch ms the countdown reaches zero. Only set while running. */
  lessonTimerEndsAt?: number | null;
  stopwatchStartTime?: number | null;
  stopwatchAccumulated?: number;
  stopwatchRunning?: boolean;
  stopwatchLaps?: number[];
  qrValue?: string;
  trelsonPins?: TrelsonPins;
  scheduleRows?: ScheduleRow[];
  /** One name per line. Used by `randomName` and `groups`. */
  nameList?: string;
  pickerCurrent?: string;
  /** Names left in this round. Missing until the first name is drawn. */
  pickerRemaining?: string[];
  groupMode?: GroupMode;
  groupNumber?: number;
  groupResult?: string[][];
  trafficLight?: TrafficLightColor;
  trafficLabels?: Record<TrafficLightColor, string>;
  /** Where the noise meter says it is too loud, 0–100. */
  noiseLimit?: number;
  /** Always a data URL, so an imported board cannot load anything remote. */
  imageSrc?: string;
};

export type PortableBoardDocumentV1 = {
  version: 1;
  board: {
    darkMode?: boolean;
    showGrid: boolean;
    snapToGrid: boolean;
    defaultLayout: boolean;
  };
  widgets: WidgetInstance[];
  meta?: {
    name?: string;
    exportedAt?: string;
  };
};

export type PersistedBoardStateV1 = PortableBoardDocumentV1 & {
  theme: BoardThemeMode;
  /** Board in the library that this one was opened from or saved as. */
  libraryId?: string | null;
};

/**
 * Shape read back from localStorage. Older builds kept the board flags at the
 * top level instead of under `board`, so both placements are tolerated on read.
 */
export type StoredBoardStateV1 = Partial<PersistedBoardStateV1> & {
  showGrid?: boolean;
  snapToGrid?: boolean;
  defaultLayout?: boolean;
};

export type BoardLibraryItemKind = "screen" | "template";

export type BoardLibraryItemV1 = {
  id: string;
  name: string;
  kind: BoardLibraryItemKind;
  updatedAt: string;
  board: PortableBoardDocumentV1;
};
