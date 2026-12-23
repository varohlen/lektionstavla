import {
  BODY_TEXT_FONT_VARIANTS,
  config as themeConfig,
  TEXT_WIDGET_BACKGROUND_VARIANTS,
  TEXT_WIDGET_COLOR_VARIANTS,
  TEXT_WIDGET_FONT_VARIANTS,
} from "../theme";
import type {
  VariantWidgetConfig,
  WidgetDefaultLayout,
  WidgetReadiness,
  WidgetType,
} from "../variant/types";
import { TRAFFIC_LIGHT_COLORS, type TrelsonPins, type WidgetInstance } from "./types";

/**
 * Everything that sets one widget type apart, except how it is drawn (see
 * `components/BoardWidget.svelte`). School variants can override label, note,
 * layout and initial state in `src/lib/variant`.
 */
export type WidgetConstraint = {
  minW: number;
  minH: number;
  keepAspect: boolean;
  aspectRatio?: number;
  autoWidth?: boolean;
};

export const WIDGET_CATEGORY_ORDER = ["Tid", "Timer", "Text", "Klass", "Övrigt"] as const;

export type WidgetCategory = (typeof WIDGET_CATEGORY_ORDER)[number];

type InitialState = NonNullable<VariantWidgetConfig["initialState"]>;

export type WidgetDefinition = {
  label: string;
  note: string;
  status?: WidgetReadiness;
  category: WidgetCategory;
  /** Contents of a 24 × 24 SVG. */
  icon: string;
  constraints: WidgetConstraint;
  defaultLayout: WidgetDefaultLayout;
  initialState?: InitialState;
  /**
   * The type's own fields, checked and with defaults filled in. Called with
   * nothing stored for a new widget. `resumeClocks` is false for boards from
   * the library or a file, whose clocks should stand still.
   */
  restore?: (
    stored: Partial<WidgetInstance>,
    initial: InitialState,
    resumeClocks: boolean,
  ) => Partial<WidgetInstance>;
};

/** The digital timer shows 99:59:59 at most, the analog dial two turns. */
export const MAX_COUNTDOWN_SECONDS = { timer: 359_999, lessonTimer: 120 * 60 };

const IMAGE_DATA_URL = /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;

// Stored boards may come from a file, so nothing about them is certain.
function isText(value: unknown): value is string {
  return typeof value === "string";
}

function toText(value: unknown, fallback: string) {
  return isText(value) ? value : fallback;
}

function toOptionalText(value: unknown) {
  return isText(value) ? value : undefined;
}

function toArray<T>(value: T[] | undefined): T[] {
  return Array.isArray(value) ? value : [];
}

function toNumber(value: unknown, fallback: number, min: number, max: number) {
  const number = Number(value ?? fallback);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
}

function toInteger(value: unknown, fallback: number, min: number, max: number) {
  return Math.floor(toNumber(value, fallback, min, max));
}

function oneOf<T extends string>(values: readonly T[], value: unknown, fallback: T): T {
  return values.includes(value as T) ? (value as T) : fallback;
}

function restoreDeadline(resume: boolean, running: unknown, time: unknown): number | null {
  return resume && running === true && typeof time === "number" && Number.isFinite(time)
    ? time
    : null;
}

function restoreTextColors(stored: Partial<WidgetInstance>) {
  return {
    textBackground: oneOf(
      TEXT_WIDGET_BACKGROUND_VARIANTS,
      stored.textBackground,
      themeConfig.textWidget.defaultBackground,
    ),
    textColor: oneOf(
      TEXT_WIDGET_COLOR_VARIANTS,
      stored.textColor,
      themeConfig.textWidget.defaultColor,
    ),
  };
}

/** In the order the add menu lists them. */
export const widgetDefinitions: Record<WidgetType, WidgetDefinition> = {
  digital: {
    label: "Digital klocka",
    note: "Stor digital klocka för klassrummet.",
    category: "Tid",
    icon: `<rect x="3" y="6" width="18" height="12" rx="2" /><path d="M9 10v4M12 10v4M15 10v4" /><circle cx="10.5" cy="12" r="0.5" fill="currentColor" />`,
    constraints: { minW: 160, minH: 72, keepAspect: false, autoWidth: true },
    defaultLayout: { x: 0, y: 0, scaleH: 0.1241, z: 2 },
  },
  lcd: {
    label: "LCD-klocka",
    note: "Retro 7-segment LCD-display.",
    category: "Tid",
    icon: `<rect x="2" y="6" width="20" height="12" rx="2" /><path d="M7 10h2v1.5H7zM7 12.5h2V14H7zM11 10h2v1.5h-2zM11 12.5h2V14h-2zM15 10h2v4" />`,
    constraints: { minW: 240, minH: 80, keepAspect: true, aspectRatio: 2.64 },
    defaultLayout: { x: 0.35, y: 0.4, w: 0.3, z: 3 },
  },
  analog: {
    label: "Analog klocka",
    note: "Klassisk analog klocka för klassrummet.",
    category: "Tid",
    icon: `<circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 3" />`,
    constraints: { minW: 220, minH: 220, keepAspect: true, aspectRatio: 1 },
    defaultLayout: { x: 0.0322, y: 0.0938, w: 0.205, z: 5 },
  },
  date: {
    label: "Datum",
    note: "Datumrad som skalar efter innehållet.",
    category: "Tid",
    icon: `<rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M8 2v4M16 2v4" />`,
    constraints: { minW: 160, minH: 24, keepAspect: false, autoWidth: true },
    defaultLayout: { x: 0.01, y: 0.105, scaleH: 0.03, z: 3 },
  },
  timer: {
    label: "Digital timer",
    note: "Exakt digital timer med snabb redigering i widgeten.",
    category: "Timer",
    icon: `<circle cx="12" cy="13" r="8" /><path d="M12 9v4l2 2M10 2h4" />`,
    constraints: { minW: 320, minH: 170, keepAspect: true, aspectRatio: 2 },
    defaultLayout: { x: 0.2665, y: 0.5026, w: 0.3075, z: 7 },
    initialState: {
      timerDuration: 15 * 60,
    },
    restore: (stored, initial, resumeClocks) => {
      const duration = toInteger(
        stored.timerDuration,
        initial.timerDuration ?? 15 * 60,
        0,
        MAX_COUNTDOWN_SECONDS.timer,
      );
      const endsAt = restoreDeadline(resumeClocks, stored.timerRunning, stored.timerEndsAt);

      return {
        timerDuration: duration,
        timerRemaining: toInteger(stored.timerRemaining, duration, 0, duration),
        timerRunning: endsAt !== null,
        timerEndsAt: endsAt,
      };
    },
  },
  lessonTimer: {
    label: "Analog timer",
    note: "Visuell analog nedräkning för lektionspass.",
    category: "Timer",
    icon: `<circle cx="12" cy="12" r="9" /><path d="M12 12V7" /><path d="M12 3a9 9 0 0 1 6.36 2.64" stroke-dasharray="2 2" />`,
    constraints: { minW: 320, minH: 300, keepAspect: true, aspectRatio: 1.1 },
    defaultLayout: { x: 0.5534, y: 0.1536, w: 0.3368, z: 6 },
    initialState: {
      lessonTimerDurationMinutes: 60,
    },
    restore: (stored, initial, resumeClocks) => {
      const minutes = toInteger(
        stored.lessonTimerDurationMinutes,
        initial.lessonTimerDurationMinutes ?? 60,
        0,
        MAX_COUNTDOWN_SECONDS.lessonTimer / 60,
      );
      const endsAt = restoreDeadline(
        resumeClocks,
        stored.lessonTimerRunning,
        stored.lessonTimerEndsAt,
      );

      return {
        lessonTimerDurationMinutes: minutes,
        lessonTimerRemaining: toInteger(stored.lessonTimerRemaining, minutes * 60, 0, minutes * 60),
        lessonTimerRunning: endsAt !== null,
        lessonTimerEndsAt: endsAt,
      };
    },
  },
  stopwatch: {
    label: "Stoppur",
    note: "Stoppur som räknar uppåt, med varvfunktion.",
    category: "Timer",
    icon: `<circle cx="12" cy="13" r="8" /><path d="M12 9v4M10 2h4M19.4 7l1.4-1.4" />`,
    constraints: { minW: 340, minH: 140, keepAspect: true, aspectRatio: 2.5 },
    defaultLayout: { x: 0.3, y: 0.35, w: 0.35, h: 0.25, z: 8 },
    restore: (stored, _initial, resumeClocks) => {
      const startTime = restoreDeadline(
        resumeClocks,
        stored.stopwatchRunning,
        stored.stopwatchStartTime,
      );

      return {
        stopwatchStartTime: startTime,
        stopwatchRunning: startTime !== null,
        stopwatchAccumulated: toInteger(stored.stopwatchAccumulated, 0, 0, Infinity),
        stopwatchLaps: toArray(stored.stopwatchLaps)
          .map((lap) => toInteger(lap, 0, 0, Infinity))
          .filter((lap) => lap > 0),
      };
    },
  },
  text: {
    label: "Rubrik",
    note: "Stor skalande rubriktext för klassrummet.",
    category: "Text",
    icon: `<path d="M6 4h12M12 4v16M8 20h8" />`,
    constraints: { minW: 140, minH: 40, keepAspect: false, autoWidth: true },
    defaultLayout: { x: 0.265, y: 0.3255, scaleH: 0.0755, z: 4 },
    initialState: {
      textValue: "Skriv rubrik",
    },
    restore: (stored, initial) => ({
      textValue: toText(stored.textValue, initial.textValue ?? "Skriv rubrik"),
      textFont: oneOf(
        TEXT_WIDGET_FONT_VARIANTS,
        stored.textFont,
        themeConfig.textWidget.defaultFont,
      ),
      ...restoreTextColors(stored),
    }),
  },
  bodyText: {
    label: "Brödtext",
    note: "Instruktioner, uppgifter och listor.",
    category: "Text",
    icon: `<path d="M4 6h16M4 10h16M4 14h10M4 18h12" />`,
    constraints: { minW: 220, minH: 140, keepAspect: false },
    defaultLayout: { x: 0.35, y: 0.25, w: 0.3, h: 0.4, z: 5 },
    initialState: {
      textValue: "Skriv instruktioner här...",
    },
    restore: (stored, initial) => ({
      textValue: toText(stored.textValue, initial.textValue ?? "Skriv instruktioner här..."),
      textScale: toNumber(stored.textScale, 1, 0.1, 10),
      bodyTextFont: oneOf(
        BODY_TEXT_FONT_VARIANTS,
        stored.bodyTextFont,
        themeConfig.bodyText.defaultFont,
      ),
      ...restoreTextColors(stored),
    }),
  },
  qrcode: {
    label: "QR-kod",
    note: "Visa QR-kod för valfri URL.",
    category: "Övrigt",
    icon: `<rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="4" height="4" rx="0.5" /><path d="M21 14h-3v3M21 21h-3v-1M18 21h-1" />`,
    constraints: { minW: 180, minH: 200, keepAspect: false },
    defaultLayout: { x: 0.4, y: 0.2, w: 0.2, h: 0.35, z: 8 },
    initialState: {
      qrValue: "",
    },
    restore: (stored, initial) => ({ qrValue: toText(stored.qrValue, initial.qrValue ?? "") }),
  },
  trelson: {
    label: "Trelson",
    note: "PIN-widget för Trelson-flöden.",
    category: "Övrigt",
    icon: `<rect x="4" y="4" width="16" height="16" rx="3" /><circle cx="9" cy="10" r="1.2" fill="currentColor" /><circle cx="15" cy="10" r="1.2" fill="currentColor" /><circle cx="9" cy="15" r="1.2" fill="currentColor" /><circle cx="15" cy="15" r="1.2" fill="currentColor" />`,
    constraints: { minW: 220, minH: 120, keepAspect: false },
    defaultLayout: { x: 0.647, y: 0.13, w: 0.173, h: 0.34, z: 9 },
    initialState: {
      trelsonPins: {
        start: "",
        resume: "",
        submit: "",
        close: "",
      },
    },
    restore: (stored, initial) => {
      const pin = (key: keyof TrelsonPins) =>
        toText(stored.trelsonPins?.[key], initial.trelsonPins?.[key] ?? "");

      return {
        trelsonPins: {
          start: pin("start"),
          resume: pin("resume"),
          submit: pin("submit"),
          close: pin("close"),
        },
      };
    },
  },
  logo: {
    label: "Logga",
    note: "Visar skolans logotyp som fristående widget.",
    category: "Övrigt",
    icon: `<rect x="3" y="6" width="18" height="12" rx="2" /><path d="M8 12h8M12 9v6" />`,
    constraints: {
      minW: 180,
      minH: 44,
      keepAspect: true,
      aspectRatio: themeConfig.logos.aspectRatio,
    },
    defaultLayout: { x: 0.01, y: 0.93, w: 0.15, z: 1 },
  },
  schedule: {
    label: "Lektionsplan",
    note: "Hållpunkter med klockslag. Den som pågår lyfts fram.",
    category: "Klass",
    icon: `<path d="M4 6h3M4 12h3M4 18h3M11 6h9M11 12h9M11 18h9" />`,
    constraints: { minW: 240, minH: 160, keepAspect: false },
    defaultLayout: { x: 0.33, y: 0.2, w: 0.32, h: 0.42, z: 8 },
    restore: (stored) => ({
      scheduleRows: toArray(stored.scheduleRows)
        .slice(0, 40)
        .map((row) => ({ time: toText(row?.time, ""), text: toText(row?.text, "") })),
    }),
  },
  randomName: {
    label: "Slumpa elev",
    note: "Drar ett namn i taget. Ingen kommer två gånger förrän alla har dragits.",
    category: "Klass",
    icon: `<circle cx="12" cy="8" r="4" /><path d="M5 20c0-3.5 3-6 7-6s7 2.5 7 6" />`,
    constraints: { minW: 260, minH: 170, keepAspect: false },
    defaultLayout: { x: 0.34, y: 0.28, w: 0.32, h: 0.34, z: 8 },
    restore: (stored) => ({
      nameList: toText(stored.nameList, ""),
      pickerCurrent: toOptionalText(stored.pickerCurrent),
      pickerRemaining: Array.isArray(stored.pickerRemaining)
        ? stored.pickerRemaining.filter(isText)
        : undefined,
    }),
  },
  groups: {
    label: "Grupper",
    note: "Delar in klassen i slumpade grupper.",
    category: "Klass",
    icon: `<circle cx="8" cy="8" r="3" /><circle cx="17" cy="9" r="2.4" /><path d="M2.5 19c0-3 2.4-5 5.5-5s5.5 2 5.5 5M16 14.2c3 0 5.5 1.7 5.5 4.3" />`,
    constraints: { minW: 320, minH: 200, keepAspect: false },
    defaultLayout: { x: 0.25, y: 0.16, w: 0.5, h: 0.52, z: 8 },
    restore: (stored) => ({
      nameList: toText(stored.nameList, ""),
      groupMode: oneOf(["count", "size"] as const, stored.groupMode, "count"),
      groupNumber: toInteger(stored.groupNumber, 4, 1, 40),
      groupResult: toArray(stored.groupResult).map((group) => toArray(group).filter(isText)),
    }),
  },
  trafficLight: {
    label: "Trafikljus",
    note: "Visar arbetssätt eller ljudnivå. Klicka på en lampa för att byta.",
    category: "Klass",
    icon: `<rect x="7" y="2.5" width="10" height="19" rx="4" /><circle cx="12" cy="7" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="12" cy="17" r="1.8" />`,
    constraints: { minW: 200, minH: 130, keepAspect: false },
    defaultLayout: { x: 0.68, y: 0.2, w: 0.26, h: 0.36, z: 8 },
    restore: (stored) => ({
      trafficLight: oneOf(TRAFFIC_LIGHT_COLORS, stored.trafficLight, "green"),
      trafficLabels: {
        red: toText(stored.trafficLabels?.red, "Tyst arbete"),
        yellow: toText(stored.trafficLabels?.yellow, "Viska"),
        green: toText(stored.trafficLabels?.green, "Prata"),
      },
    }),
  },
  noiseMeter: {
    label: "Ljudmätare",
    note: "Visar när det blir för högt i klassrummet. Ljudet spelas inte in.",
    category: "Klass",
    icon: `<rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />`,
    constraints: { minW: 260, minH: 150, keepAspect: false },
    defaultLayout: { x: 0.36, y: 0.6, w: 0.28, h: 0.26, z: 8 },
    restore: (stored) => ({ noiseLimit: toInteger(stored.noiseLimit, 60, 10, 95) }),
  },
  image: {
    label: "Bild",
    note: "En bild från datorn. Den sparas i webbläsaren och skickas ingenstans.",
    category: "Övrigt",
    icon: `<rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8.5" cy="9.5" r="1.5" /><path d="M21 16l-5-5L5 20" />`,
    constraints: { minW: 120, minH: 90, keepAspect: false },
    defaultLayout: { x: 0.35, y: 0.2, w: 0.3, h: 0.4, z: 8 },
    restore: (stored) => ({
      imageSrc:
        isText(stored.imageSrc) && IMAGE_DATA_URL.test(stored.imageSrc)
          ? stored.imageSrc
          : undefined,
    }),
  },
};
