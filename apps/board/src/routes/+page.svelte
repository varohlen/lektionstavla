<script lang="ts">
    import AddWidgetMenu from "$lib/components/AddWidgetMenu.svelte";
    import { browser } from "$app/environment";
    import {
        clamp,
        cloneWidgetInstance,
        cloneWidgetInstances,
        createPortableBoardDocument,
        createPersistedBoardState,
        defaultPreferences,
        deleteBoardLibraryItem,
        extendCountdown,
        finishExpiredCountdowns,
        formatTimer,
        getMissingWidgetTypes,
        getBoardLibraryItem,
        getStopwatchElapsed,
        getTrelsonSectionCount,
        getWidgetRemainingSeconds,
        isCountdown,
        isCountdownRunning,
        isPortableBoardDocumentV1,
        loadPreferences,
        pauseWidgetClocks,
        projectWidget,
        rebaseWidget,
        resetCountdown,
        resizeWidget,
        runCountdownUntil,
        savePreferences,
        setCountdown,
        snapToGridValue,
        toggleCountdown,
        widgetConstraints,
        listBoardLibraryItems,
        saveBoardLibraryItem,
        type BoardLibraryItemV1,
        type BoardSize,
        type BoardThemeMode,
        type PersistedBoardStateV1,
        type PortableBoardDocumentV1,
        type Preferences,
        type ResizeCorner,
        type StoredBoardStateV1,
        type TrelsonPins,
        type WidgetInstance,
        type WidgetView,
    } from "$lib/board";
    import { playChime, unlockAudio } from "$lib/device/chime";
    import { startTicker } from "$lib/device/ticker";
    import { createWakeLock } from "$lib/device/wakeLock";
    import FloatingControls from "$lib/components/FloatingControls.svelte";
    import SettingsPanel from "$lib/components/SettingsPanel.svelte";
    import AnalogClockWidget from "$lib/components/widgets/AnalogClockWidget.svelte";
    import DateWidget from "$lib/components/widgets/DateWidget.svelte";
    import DigitalClockWidget from "$lib/components/widgets/DigitalClockWidget.svelte";
    import LcdClockWidget from "$lib/components/widgets/LcdClockWidget.svelte";
    import LessonTimerWidget from "$lib/components/widgets/LessonTimerWidget.svelte";
    import LogoWidget from "$lib/components/widgets/LogoWidget.svelte";
    import TextWidget from "$lib/components/widgets/TextWidget.svelte";
    import TimerWidget from "$lib/components/widgets/TimerWidget.svelte";
    import StopwatchWidget from "$lib/components/widgets/StopwatchWidget.svelte";
    import TrelsonWidget from "$lib/components/widgets/TrelsonWidget.svelte";
    import { getTrelsonHeight } from "$lib/components/widgets/trelsonMetrics";
    import WidgetLoadError from "$lib/components/widgets/WidgetLoadError.svelte";
	import {
		BODY_TEXT_FONT_VARIANTS,
		config as themeConfig,
        TEXT_WIDGET_BACKGROUND_VARIANTS,
        TEXT_WIDGET_COLOR_VARIANTS,
        TEXT_WIDGET_FONT_VARIANTS,
        type BodyTextFontVariant,
        type TextWidgetBackgroundVariant,
		type TextWidgetColorVariant,
		type TextWidgetFontVariant,
	} from "$lib/theme";
	import {
		config as variantConfig,
		type WidgetDefaultLayout,
		type WidgetType,
		type WidgetReadiness,
	} from "$lib/variant";
	import { onMount } from "svelte";

	type Theme = BoardThemeMode;
    type PointerDrag = {
        id: string;
        pointerId: number;
        startX: number;
        startY: number;
        /** Geometry on screen when the drag started. */
        start: WidgetView;
        /** False until the pointer moves, so a plain click changes nothing. */
        moved: boolean;
        /** Set when resizing, otherwise the widget is moved. */
        corner?: ResizeCorner;
    };
    const INITIAL_BOARD_WIDTH = 1366;
    const INITIAL_BOARD_HEIGHT = 768;
    const STORAGE_KEY = "lektionstavla.board.v1";
    const STORAGE_SAVE_DELAY_MS = 180;
    /** Often enough that timers never skip a second or finish late. */
    const TICK_INTERVAL_MS = 250;

    // The editor and the QR encoder make up most of the JavaScript and are not
    // on every board, so they are fetched when first needed.
    const loadBodyTextWidget = () =>
        import("$lib/components/widgets/BodyTextWidget.svelte");
    const loadQrCodeWidget = () =>
        import("$lib/components/widgets/QrCodeWidget.svelte");

    const trelsonEnabled = themeConfig.features.trelson;
	const textWidgetFontVariants = [...TEXT_WIDGET_FONT_VARIANTS];
	const bodyTextFontVariants = [...BODY_TEXT_FONT_VARIANTS];
	const textWidgetBackgroundVariants = [...TEXT_WIDGET_BACKGROUND_VARIANTS];
	const textWidgetColorVariants = [...TEXT_WIDGET_COLOR_VARIANTS];
	const variantWidgetEntries = Object.entries(variantConfig.widgets) as [
		WidgetType,
		{
			label: string;
			readiness: { status: WidgetReadiness; note?: string };
			enabled: boolean;
			defaultLayout: WidgetDefaultLayout;
		},
	][];
	const widgetLabels = Object.fromEntries(
		variantWidgetEntries.map(([type, widget]) => [type, widget.label]),
	) as Record<WidgetType, string>;
	const widgetReadiness = Object.fromEntries(
		variantWidgetEntries.map(([type, widget]) => [type, widget.readiness]),
	) as Record<WidgetType, { status: WidgetReadiness; note?: string }>;

    const digitalTimeFormatter = new Intl.DateTimeFormat("sv-SE", {
        hour: "2-digit",
        minute: "2-digit",
    });

    const dateFormatter = new Intl.DateTimeFormat("sv-SE", {
        weekday: "long",
        day: "numeric",
        month: "long",
    });

	const widgetDefaults = Object.fromEntries(
		variantWidgetEntries.map(([type, widget]) => [type, widget.defaultLayout]),
	) as Record<WidgetType, WidgetDefaultLayout>;
	const enabledWidgetTypes = variantWidgetEntries
		.filter(
			([type, widget]) => widget.enabled && (trelsonEnabled || type !== "trelson"),
		)
		.map(([type]) => type);
	const initialWidgetTypes = variantConfig.initialBoard.widgets.filter((type) =>
		enabledWidgetTypes.includes(type),
	);

    let widgetIdCounter = 0;
    const defaultTrelsonPins: TrelsonPins = {
        start: "",
        resume: "",
        submit: "",
        close: "",
    };

    function getWidgetInitialState(type: WidgetType) {
        return variantConfig.widgets[type].initialState;
    }

    function nextWidgetId(type: WidgetType) {
        widgetIdCounter += 1;
        return `${type}-${widgetIdCounter}`;
    }

    function setWidgetIdCounterFromWidgets(instances: WidgetInstance[]) {
        widgetIdCounter = instances.reduce((maxId, widget) => {
            const suffix = Number(widget.id.match(/-(\d+)$/)?.[1] ?? 0);
            return Math.max(maxId, suffix);
        }, 0);
    }

    /** The inline script in app.html has already applied the stored theme. */
    function readInitialTheme(): Theme {
        if (!browser) return "light";
        const shell = document.querySelector<HTMLElement>(".screen-shell");
        return shell?.dataset.theme === "dark" ? "dark" : "light";
    }

    let boardElement = $state<HTMLElement | null>(null);
    let boardSize = $state<BoardSize>({
        width: INITIAL_BOARD_WIDTH,
        height: INITIAL_BOARD_HEIGHT,
    });
    let now = $state(new Date());
    let theme = $state<Theme>(readInitialTheme());
    let addMenuOpen = $state(false);
    let settingsOpen = $state(false);
    let showGrid = $state(false);
    let snapToGrid = $state(false);
    let defaultLayout = $state(true);
    let fullscreenActive = $state(false);
    let fullscreenHintVisible = $state(false);
    let fullscreenDockVisible = $state(false);
    let fullscreenDockTimeoutId: number | null = null;
    const FULLSCREEN_DOCK_TRIGGER_ZONE = 80;
    const FULLSCREEN_DOCK_HIDE_DELAY = 2400;
    let selectedWidgetId = $state<string | null>(null);
    let pointerDrag = $state<PointerDrag | null>(null);
    let preferences = $state<Preferences>({ ...defaultPreferences });
    let boardLibraryItems = $state<BoardLibraryItemV1[]>([]);
    // Must be reactive: the autosave effect below bails out on the first run
    // (before onMount), so a plain variable would leave it without any tracked
    // dependency and it would never run again.
    let storageReady = $state(false);
    /** Last payload written to localStorage, used to skip identical writes. */
    let lastPersistedSnapshot: string | null = null;
    // Empty until the saved board has been read in the browser. The server knows
    // neither the board nor the local time, so it renders no widgets.
    let widgets = $state<WidgetInstance[]>([]);

    const digitalTime = $derived(digitalTimeFormatter.format(now));
    const currentDate = $derived(dateFormatter.format(now));
    const secondAngle = $derived(now.getSeconds() * 6);
    const minuteAngle = $derived(now.getMinutes() * 6 + now.getSeconds() * 0.1);
    const hourAngle = $derived(
        ((now.getHours() % 12) + now.getMinutes() / 60) * 30,
    );
    const clockRunning = $derived(
        widgets.some(
            (widget) =>
                (isCountdown(widget) && isCountdownRunning(widget)) ||
                (widget.type === "stopwatch" && widget.stopwatchRunning),
        ),
    );
    const keepScreenOn = $derived(fullscreenActive || clockRunning);
    const activeLogo = $derived(
        theme === "dark" ? themeConfig.logos.dark : themeConfig.logos.light,
    );
    const hasWidgets = $derived(widgets.length > 0);
    const showBoardGuide = $derived(
        storageReady && (!hasWidgets || defaultLayout),
    );
    const orderedWidgets = $derived([...widgets].sort((a, b) => a.z - b.z));
    const widgetMenuEntries = $derived(
        enabledWidgetTypes.map((type) => ({
            key: type,
            label: widgetLabels[type],
            count: widgets.filter((widget) => widget.type === type).length,
            status: widgetReadiness[type].status,
            note: widgetReadiness[type].note,
            onAdd: () => addWidget(type),
        })),
    );

    function getBoardSize(): BoardSize {
        const rect = boardElement?.getBoundingClientRect();

        return {
            width: rect?.width || INITIAL_BOARD_WIDTH,
            height: rect?.height || INITIAL_BOARD_HEIGHT,
        };
    }

    function getView(widget: WidgetInstance) {
        return projectWidget(
            widget,
            boardSize,
            widget.id === selectedWidgetId,
        );
    }

    function getTopZ() {
        return widgets.reduce((maxZ, widget) => Math.max(maxZ, widget.z), 0);
    }

    function findWidget(id: string) {
        return widgets.find((widget) => widget.id === id);
    }

    function createWidgetInstance(
        type: WidgetType,
        boardWidth = INITIAL_BOARD_WIDTH,
        boardHeight = INITIAL_BOARD_HEIGHT,
        options?: {
            useDefaultZ?: boolean;
            offsetIndex?: number;
        },
    ): WidgetInstance {
        if (!enabledWidgetTypes.includes(type)) {
            throw new Error(
                `Widget type "${type}" is disabled in the active theme.`,
            );
        }

        const widget = widgetDefaults[type];
        const constraints = widgetConstraints[type];
        const projectedScaleHeight =
            widget.scaleH !== undefined
                ? Math.round(widget.scaleH * boardHeight)
                : undefined;
        const projectedWidth =
            widget.w !== undefined
                ? Math.round(widget.w * boardWidth)
                : constraints.minW;
        const projectedHeight =
            projectedScaleHeight !== undefined
                ? projectedScaleHeight
                : widget.h !== undefined
                  ? Math.round(widget.h * boardHeight)
                  : constraints.keepAspect && constraints.aspectRatio
                    ? Math.round(projectedWidth / constraints.aspectRatio)
                    : constraints.minH;
        const width = Math.max(constraints.minW, projectedWidth);
        const height = Math.max(constraints.minH, projectedHeight);
        const offsetPixels = (options?.offsetIndex ?? 0) * 24;

        const instance: WidgetInstance = {
            id: nextWidgetId(type),
            type,
            x: Math.max(
                0,
                Math.min(
                    Math.round(widget.x * boardWidth) + offsetPixels,
                    boardWidth - width,
                ),
            ),
            y: Math.max(
                0,
                Math.min(
                    Math.round(widget.y * boardHeight) + offsetPixels,
                    boardHeight - height,
                ),
            ),
            w: width,
            h: height,
            z: options?.useDefaultZ ? widget.z : getTopZ() + 1,
            boardSize: { width: boardWidth, height: boardHeight },
        };

        if (projectedScaleHeight !== undefined) {
            instance.scaleH = projectedScaleHeight;
        }

        if (type === "text") {
            instance.textValue =
                getWidgetInitialState(type)?.textValue ?? "Skriv rubrik";
            instance.textFont = themeConfig.textWidget.defaultFont;
            instance.textBackground = themeConfig.textWidget.defaultBackground;
            instance.textColor = themeConfig.textWidget.defaultColor;
        }

        if (type === "bodyText") {
            instance.textValue =
                getWidgetInitialState(type)?.textValue ??
                "Skriv instruktioner här...";
            instance.bodyTextFont = themeConfig.bodyText.defaultFont;
            instance.textBackground = themeConfig.textWidget.defaultBackground;
            instance.textColor = themeConfig.textWidget.defaultColor;
        }

        if (type === "timer") {
            const defaultDuration =
                getWidgetInitialState(type)?.timerDuration ?? 15 * 60;
            instance.timerDuration = defaultDuration;
            instance.timerRemaining = defaultDuration;
            instance.timerRunning = false;
            instance.timerEndsAt = null;
        }

        if (type === "lessonTimer") {
            const defaultDurationMinutes =
                getWidgetInitialState(type)?.lessonTimerDurationMinutes ?? 60;
            instance.lessonTimerDurationMinutes = defaultDurationMinutes;
            instance.lessonTimerRemaining = defaultDurationMinutes * 60;
            instance.lessonTimerRunning = false;
            instance.lessonTimerEndsAt = null;
        }

        if (type === "stopwatch") {
            instance.stopwatchStartTime = null;
            instance.stopwatchAccumulated = 0;
            instance.stopwatchRunning = false;
            instance.stopwatchLaps = [];
        }

        if (type === "qrcode") {
            instance.qrValue = getWidgetInitialState(type)?.qrValue ?? "";
        }

        if (type === "trelson") {
            instance.trelsonPins = {
                ...defaultTrelsonPins,
                ...getWidgetInitialState(type)?.trelsonPins,
            };
            instance.h = getTrelsonHeight(
                instance.w,
                getTrelsonSectionCount(instance, false),
            );
        }

        return instance;
    }

    function isBoardSize(value: unknown): value is BoardSize {
        const size = value as BoardSize | undefined;
        return (
            Number.isFinite(size?.width) &&
            Number.isFinite(size?.height) &&
            size!.width > 0 &&
            size!.height > 0
        );
    }

    /**
     * Validates a stored widget. With `resumeClocks`, timers and stopwatches
     * that were running keep running, which is what a reload should do. Boards
     * that are opened from the library or a file start paused.
     */
    function restoreWidgetInstance(
        widget: Partial<WidgetInstance>,
        currentSize: BoardSize,
        resumeClocks = false,
    ): WidgetInstance | null {
        if (!widget?.type || !enabledWidgetTypes.includes(widget.type)) {
            return null;
        }

        const { width: boardWidth, height: boardHeight } = isBoardSize(
            widget.boardSize,
        )
            ? widget.boardSize
            : currentSize;

        const restored = {
            ...createWidgetInstance(widget.type, boardWidth, boardHeight, {
                useDefaultZ: true,
            }),
            ...widget,
            id:
                typeof widget.id === "string" && widget.id.length > 0
                    ? widget.id
                    : nextWidgetId(widget.type),
            type: widget.type,
            boardSize: { width: boardWidth, height: boardHeight },
        } satisfies WidgetInstance;

        const constraints = widgetConstraints[restored.type];

        restored.w = clamp(
            Number(restored.w) || constraints.minW,
            constraints.minW,
            boardWidth,
        );

        if (restored.type === "trelson") {
            restored.h = getTrelsonHeight(
                restored.w,
                getTrelsonSectionCount(restored, false),
            );
        } else if (constraints.keepAspect && constraints.aspectRatio) {
            restored.h = restored.w / constraints.aspectRatio;
        } else {
            restored.h = clamp(
                Number(restored.h) || constraints.minH,
                constraints.minH,
                boardHeight,
            );
        }

        const maxX = Math.max(0, boardWidth - restored.w);
        const maxY = Math.max(0, boardHeight - restored.h);

        restored.x = clamp(Number(restored.x) || 0, 0, maxX);
        restored.y = clamp(Number(restored.y) || 0, 0, maxY);
        restored.z = Math.max(1, Math.floor(Number(restored.z) || 1));

        if (constraints.autoWidth) {
            restored.scaleH = clamp(
                Number(restored.scaleH ?? restored.h) || restored.h,
                constraints.minH,
                boardHeight,
            );
        }

        if (restored.type === "timer") {
            const defaultDuration =
                getWidgetInitialState(restored.type)?.timerDuration ?? 15 * 60;
            restored.timerDuration = clamp(
                Math.floor(Number(restored.timerDuration) || defaultDuration),
                0,
                359999,
            );
            restored.timerRemaining = clamp(
                Math.floor(
                    Number(restored.timerRemaining ?? restored.timerDuration),
                ) || 0,
                0,
                restored.timerDuration,
            );
            if (
                !resumeClocks ||
                !restored.timerRunning ||
                !Number.isFinite(restored.timerEndsAt)
            ) {
                restored.timerRunning = false;
                restored.timerEndsAt = null;
            }
        }

        if (restored.type === "lessonTimer") {
            const defaultDurationMinutes =
                getWidgetInitialState(restored.type)?.lessonTimerDurationMinutes ??
                60;
            restored.lessonTimerDurationMinutes = clamp(
                Math.floor(
                    Number(restored.lessonTimerDurationMinutes) ||
                        defaultDurationMinutes,
                ),
                0,
                120,
            );
            restored.lessonTimerRemaining = clamp(
                Math.floor(
                    Number(
                        restored.lessonTimerRemaining ??
                            restored.lessonTimerDurationMinutes * 60,
                    ),
                ) || 0,
                0,
                restored.lessonTimerDurationMinutes * 60,
            );
            if (
                !resumeClocks ||
                !restored.lessonTimerRunning ||
                !Number.isFinite(restored.lessonTimerEndsAt)
            ) {
                restored.lessonTimerRunning = false;
                restored.lessonTimerEndsAt = null;
            }
        }

        if (restored.type === "stopwatch") {
            if (
                !resumeClocks ||
                !restored.stopwatchRunning ||
                !Number.isFinite(restored.stopwatchStartTime)
            ) {
                restored.stopwatchStartTime = null;
                restored.stopwatchRunning = false;
            }
            restored.stopwatchAccumulated = Math.max(
                0,
                Math.floor(Number(restored.stopwatchAccumulated) || 0),
            );
            restored.stopwatchLaps = Array.isArray(restored.stopwatchLaps)
                ? restored.stopwatchLaps
                      .map((lap) => Math.max(0, Math.floor(Number(lap) || 0)))
                      .filter((lap) => lap > 0)
                : [];
        }

        if (restored.type === "text") {
            restored.textFont = textWidgetFontVariants.includes(
                restored.textFont ?? themeConfig.textWidget.defaultFont,
            )
                ? (restored.textFont as TextWidgetFontVariant)
                : themeConfig.textWidget.defaultFont;
            restored.textBackground = textWidgetBackgroundVariants.includes(
                restored.textBackground ??
                    themeConfig.textWidget.defaultBackground,
            )
                ? (restored.textBackground as TextWidgetBackgroundVariant)
                : themeConfig.textWidget.defaultBackground;
            restored.textColor = textWidgetColorVariants.includes(
                restored.textColor ?? themeConfig.textWidget.defaultColor,
            )
                ? (restored.textColor as TextWidgetColorVariant)
                : themeConfig.textWidget.defaultColor;
        }

        if (restored.type === "bodyText") {
            restored.textScale = clamp(Number(restored.textScale) || 1, 0.1, 10);
            restored.bodyTextFont = bodyTextFontVariants.includes(
                restored.bodyTextFont ?? themeConfig.bodyText.defaultFont,
            )
                ? (restored.bodyTextFont as BodyTextFontVariant)
                : themeConfig.bodyText.defaultFont;
            restored.textBackground = textWidgetBackgroundVariants.includes(
                restored.textBackground ??
                    themeConfig.textWidget.defaultBackground,
            )
                ? (restored.textBackground as TextWidgetBackgroundVariant)
                : themeConfig.textWidget.defaultBackground;
            restored.textColor = textWidgetColorVariants.includes(
                restored.textColor ?? themeConfig.textWidget.defaultColor,
            )
                ? (restored.textColor as TextWidgetColorVariant)
                : themeConfig.textWidget.defaultColor;
        }

        if (restored.type === "qrcode") {
            restored.qrValue =
                typeof restored.qrValue === "string"
                    ? restored.qrValue
                    : (getWidgetInitialState(restored.type)?.qrValue ?? "");
        }

        if (restored.type === "trelson") {
            restored.trelsonPins = {
                ...defaultTrelsonPins,
                ...getWidgetInitialState(restored.type)?.trelsonPins,
                ...restored.trelsonPins,
            };
        }

        return restored;
    }

    function loadPersistedBoardState(
        size: BoardSize,
    ): PersistedBoardStateV1 | null {
        try {
            const raw = window.localStorage.getItem(STORAGE_KEY);

            if (!raw) return null;

            const parsed = JSON.parse(raw) as StoredBoardStateV1;

            if (parsed.version !== 1 || !Array.isArray(parsed.widgets)) {
                return null;
            }

            const restoredWidgets = parsed.widgets
                .map((widget) => restoreWidgetInstance(widget, size, true))
                .filter((widget): widget is WidgetInstance => widget !== null)
                .sort((a, b) => a.z - b.z);

            return {
                version: 1,
                theme:
                    parsed.theme === "dark"
                        ? "dark"
                        : parsed.board?.darkMode
                          ? "dark"
                          : "light",
                board: {
                    darkMode: parsed.board?.darkMode,
                    showGrid: Boolean(parsed.board?.showGrid ?? parsed.showGrid),
                    snapToGrid: Boolean(parsed.board?.snapToGrid ?? parsed.snapToGrid),
                    defaultLayout: Boolean(
                        parsed.board?.defaultLayout ?? parsed.defaultLayout,
                    ),
                },
                widgets:
                    restoredWidgets.length > 0
                        ? restoredWidgets
                        : createInitialWidgets(size.width, size.height),
            };
        } catch (error) {
            console.warn("Failed to load saved board state", error);
            return null;
        }
    }

    function savePersistedBoardState(snapshot: PersistedBoardStateV1) {
        const serialized = JSON.stringify(snapshot);

        if (serialized === lastPersistedSnapshot) return;

        try {
            window.localStorage.setItem(STORAGE_KEY, serialized);
            lastPersistedSnapshot = serialized;
        } catch (error) {
            console.warn("Failed to save board state", error);
        }
    }

    function createPersistedBoardSnapshot(): PersistedBoardStateV1 {
        return createPersistedBoardState({
            theme,
            showGrid,
            snapToGrid,
            defaultLayout,
            widgets: cloneWidgetInstances(widgets),
        });
    }

    /** Copy of the board to keep or share, with all clocks paused. */
    function createPortableBoardSnapshot(name?: string): PortableBoardDocumentV1 {
        const copies = cloneWidgetInstances(widgets);

        for (const widget of copies) pauseWidgetClocks(widget);

        return createPortableBoardDocument({
            theme,
            showGrid,
            snapToGrid,
            defaultLayout,
            widgets: copies,
            meta: {
                name,
                exportedAt: new Date().toISOString(),
            },
        });
    }

    async function refreshBoardLibrary() {
        if (typeof window === "undefined") return;

        try {
            boardLibraryItems = await listBoardLibraryItems();
        } catch (error) {
            console.warn("Failed to load board library", error);
        }
    }

    async function saveCurrentBoard(kind: BoardLibraryItemV1["kind"]) {
        if (typeof window === "undefined") return;

        const suggestedName =
            kind === "template"
                ? `Mall ${new Date().toLocaleDateString("sv-SE")}`
                : `Tavla ${new Date().toLocaleDateString("sv-SE")}`;
        const name = window.prompt(
            kind === "template"
                ? "Namn på mallen:"
                : "Namn på den sparade tavlan:",
            suggestedName,
        );

        if (!name || !name.trim()) return;

        try {
            await saveBoardLibraryItem({
                name: name.trim(),
                kind,
                board: createPortableBoardSnapshot(name.trim()),
            });
            await refreshBoardLibrary();
        } catch (error) {
            console.warn("Failed to save board locally", error);
            window.alert("Det gick inte att spara tavlan lokalt.");
        }
    }

    function applyPortableBoard(boardDocument: PortableBoardDocumentV1) {
        const missingWidgetTypes = getMissingWidgetTypes(
            boardDocument,
            enabledWidgetTypes,
        );
        const size = getBoardSize();
        const restoredWidgets = boardDocument.widgets
            .map((widget) => restoreWidgetInstance(widget, size))
            .filter((widget): widget is WidgetInstance => widget !== null)
            .sort((a, b) => a.z - b.z);

        if (restoredWidgets.length === 0) {
            window.alert(
                "Den importerade tavlan innehöll inga widgets som stöds i den här varianten.",
            );
            return false;
        }

        widgets = restoredWidgets;
        if (typeof boardDocument.board.darkMode === "boolean") {
            theme = boardDocument.board.darkMode ? "dark" : "light";
        }
        setWidgetIdCounterFromWidgets(restoredWidgets);
        showGrid = boardDocument.board.showGrid;
        snapToGrid = boardDocument.board.snapToGrid;
        defaultLayout = boardDocument.board.defaultLayout;
        selectedWidgetId = null;
        pointerDrag = null;
        addMenuOpen = false;
        settingsOpen = false;
        flushPersistedBoardState();

        if (missingWidgetTypes.length > 0) {
            const missingNames = missingWidgetTypes
                .map((type) => widgetLabels[type] ?? type)
                .join(", ");

            window.alert(
                `Tavlan importerades, men vissa widgets kunde inte visas i den här varianten: ${missingNames}.`,
            );
        }

        return true;
    }

    function exportBoard() {
        if (typeof window === "undefined") return;

        const snapshot = createPortableBoardSnapshot();
        const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
            type: "application/json",
        });
        const url = window.URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        const dateStamp = new Date().toISOString().slice(0, 10);

        anchor.href = url;
        anchor.download = `lektionstavla-board-${dateStamp}.json`;
        document.body.append(anchor);
        anchor.click();
        anchor.remove();
        window.URL.revokeObjectURL(url);
    }

    async function importBoard(file: File) {
        try {
            const raw = await file.text();
            const parsed = JSON.parse(raw) as unknown;

            if (!isPortableBoardDocumentV1(parsed)) {
                window.alert("Filen verkar inte vara en giltig Lektionstavla-board.");
                return;
            }

            applyPortableBoard(parsed);
        } catch (error) {
            console.warn("Failed to import board", error);
            window.alert("Det gick inte att importera tavlan. Kontrollera att filen är giltig JSON.");
        }
    }

    async function loadBoardFromLibrary(id: string) {
        try {
            const item = await getBoardLibraryItem(id);

            if (!item) {
                window.alert("Den sparade tavlan kunde inte hittas.");
                await refreshBoardLibrary();
                return;
            }

            applyPortableBoard(item.board);
        } catch (error) {
            console.warn("Failed to load board from library", error);
            window.alert("Det gick inte att läsa den sparade tavlan.");
        }
    }

    async function removeBoardFromLibrary(id: string) {
        const item = boardLibraryItems.find((entry) => entry.id === id);
        const label = item?.name ?? "den sparade tavlan";

        if (!window.confirm(`Ta bort ${label}?`)) return;

        try {
            await deleteBoardLibraryItem(id);
            await refreshBoardLibrary();
        } catch (error) {
            console.warn("Failed to delete board from library", error);
            window.alert("Det gick inte att ta bort den sparade tavlan.");
        }
    }

    function flushPersistedBoardState() {
        if (!storageReady || typeof window === "undefined") {
            return;
        }

        savePersistedBoardState(createPersistedBoardSnapshot());
    }

    $effect(() => {
        if (!storageReady || typeof window === "undefined") {
            return;
        }

        const snapshot = createPersistedBoardSnapshot();

        const timeoutId = window.setTimeout(() => {
            savePersistedBoardState(snapshot);
        }, STORAGE_SAVE_DELAY_MS);

        return () => {
            window.clearTimeout(timeoutId);
        };
    });

    $effect(() => {
        const wakeLock = createWakeLock();
        $effect(() => wakeLock.setWanted(keepScreenOn));
        return () => wakeLock.destroy();
    });

    function createInitialWidgets(
        boardWidth = INITIAL_BOARD_WIDTH,
        boardHeight = INITIAL_BOARD_HEIGHT,
    ) {
        return initialWidgetTypes
            .map((type) =>
                createWidgetInstance(type, boardWidth, boardHeight, {
                    useDefaultZ: true,
                }),
            )
            .sort((a, b) => a.z - b.z);
    }

    function addWidget(type: WidgetType) {
        if (!enabledWidgetTypes.includes(type)) return;

        const { width, height } = getBoardSize();
        const offsetIndex = widgets.filter(
            (widget) => widget.type === type,
        ).length;
        const nextWidget = createWidgetInstance(type, width, height, {
            offsetIndex,
        });

        widgets = [...widgets, nextWidget];
        defaultLayout = false;
        selectedWidgetId = nextWidget.id;
    }

    function selectWidget(id: string) {
        selectedWidgetId = id;
    }

    function removeWidget(id: string) {
        widgets = widgets.filter((widget) => widget.id !== id);
        defaultLayout = false;

        if (selectedWidgetId === id) {
            selectedWidgetId = null;
        }
    }

    function moveWidgetLayer(id: string, direction: "forward" | "backward") {
        const orderedIds = [...widgets]
            .sort((a, b) => a.z - b.z)
            .map((widget) => widget.id);
        const currentIndex = orderedIds.indexOf(id);

        if (currentIndex === -1) return;

        const swapIndex =
            direction === "forward" ? currentIndex + 1 : currentIndex - 1;

        if (swapIndex < 0 || swapIndex >= orderedIds.length) return;

        const widget = findWidget(id);
        const otherWidget = findWidget(orderedIds[swapIndex]);

        if (!widget || !otherWidget) return;

        const currentZ = widget.z;
        widget.z = otherWidget.z;
        otherWidget.z = currentZ;
    }

    function findCountdown(id: string) {
        const widget = findWidget(id);
        return isCountdown(widget) ? widget : undefined;
    }

    function setCountdownSeconds(id: string, seconds: number) {
        const widget = findCountdown(id);
        if (widget) setCountdown(widget, seconds);
    }

    function toggleCountdownWidget(id: string) {
        const widget = findCountdown(id);
        if (!widget) return;

        prepareSound();
        now = new Date();
        toggleCountdown(widget, now.getTime());
    }

    function resetCountdownWidget(id: string) {
        const widget = findCountdown(id);
        if (widget) resetCountdown(widget);
    }

    function addCountdownMinute(id: string) {
        const widget = findCountdown(id);
        if (!widget) return;

        prepareSound();
        now = new Date();
        extendCountdown(widget, 60, now.getTime());
    }

    function runCountdownWidgetUntil(id: string, time: string) {
        const widget = findCountdown(id);
        if (!widget) return "invalid";

        prepareSound();
        now = new Date();
        return runCountdownUntil(widget, time, now);
    }

    /** Must run in a click, or the browser refuses to play the sound later. */
    function prepareSound() {
        if (preferences.soundEnabled) unlockAudio();
    }

    function toggleSound() {
        preferences.soundEnabled = !preferences.soundEnabled;
        savePreferences(preferences);
        if (preferences.soundEnabled) playChime(preferences.soundVolume);
    }

    function setSoundVolume(volume: number) {
        preferences.soundVolume = volume;
        savePreferences(preferences);
    }

    /**
     * Advances the clock. Running countdowns are derived from their absolute
     * deadline, so they stay correct even when the interval is throttled
     * (background tab, sleeping display). They are not written back every
     * second, which would also save the board every second.
     */
    function tickClockAndTimers() {
        now = new Date();
        return finishExpiredCountdowns(widgets, now.getTime());
    }

    function handleTick() {
        const finished = tickClockAndTimers();

        if (finished.length > 0 && preferences.soundEnabled) {
            playChime(preferences.soundVolume);
        }
    }

    function toggleStopwatch(id: string) {
        const widget = findWidget(id);
        if (!widget || widget.type !== "stopwatch") return;
        if (widget.stopwatchRunning) {
            pauseWidgetClocks(widget);
        } else {
            widget.stopwatchStartTime = Date.now();
            widget.stopwatchRunning = true;
        }
    }

    function resetStopwatch(id: string) {
        const widget = findWidget(id);
        if (!widget || widget.type !== "stopwatch") return;
        widget.stopwatchStartTime = null;
        widget.stopwatchAccumulated = 0;
        widget.stopwatchRunning = false;
        widget.stopwatchLaps = [];
    }

    function lapStopwatch(id: string) {
        const widget = findWidget(id);
        if (!widget || widget.type !== "stopwatch") return;
        const elapsed = getStopwatchElapsed(widget);
        widget.stopwatchLaps = [elapsed, ...(widget.stopwatchLaps ?? [])];
    }

    function updateQrValue(id: string, value: string) {
        const widget = findWidget(id);
        if (!widget || widget.type !== "qrcode") return;
        widget.qrValue = value;
    }

    function toggleTheme() {
        theme = theme === "light" ? "dark" : "light";
    }

    function toggleTextWidgetFont(id: string) {
        const widget = findWidget(id);
        if (!widget || widget.type !== "text") return;
        const currentIndex = textWidgetFontVariants.indexOf(
            widget.textFont ?? themeConfig.textWidget.defaultFont,
        );
        const nextIndex = (currentIndex + 1) % textWidgetFontVariants.length;

        widget.textFont = textWidgetFontVariants[nextIndex];
    }

    function setTextWidgetBackground(
        id: string,
        background: TextWidgetBackgroundVariant,
    ) {
        const widget = findWidget(id);
        if (!widget || widget.type !== "text") return;
        widget.textBackground = background;
    }

    function setTextWidgetColor(id: string, color: TextWidgetColorVariant) {
        const widget = findWidget(id);
        if (!widget || widget.type !== "text") return;
        widget.textColor = color;
    }

    function updateTextWidgetValue(id: string, value: string) {
        const widget = findWidget(id);
        if (!widget || (widget.type !== "text" && widget.type !== "bodyText"))
            return;

        // The width of a heading follows its text. Placing it on this board first
        // keeps it from sliding sideways while typing.
        if (widget.type === "text") {
            rebaseWidget(widget, getView(widget), boardSize);
        }
        widget.textValue = value;
    }

    function setBodyTextWidgetFont(id: string, font: BodyTextFontVariant) {
        const widget = findWidget(id);
        if (!widget || widget.type !== "bodyText") return;

        widget.bodyTextFont = font;
    }

    function setBodyTextWidgetBackground(
        id: string,
        background: TextWidgetBackgroundVariant,
    ) {
        const widget = findWidget(id);
        if (!widget || widget.type !== "bodyText") return;

        widget.textBackground = background;
    }

    function setBodyTextWidgetColor(
        id: string,
        color: TextWidgetColorVariant,
    ) {
        const widget = findWidget(id);
        if (!widget || widget.type !== "bodyText") return;

        widget.textColor = color;
    }

    function updateTrelsonPin(
        id: string,
        field: keyof TrelsonPins,
        value: string,
    ) {
        const widget = findWidget(id);
        if (!widget || widget.type !== "trelson") return;

        const sanitized = value.replace(/\D/g, "").slice(0, 8);
        widget.trelsonPins = {
            ...defaultTrelsonPins,
            ...widget.trelsonPins,
            [field]: sanitized,
        };
    }

    function toggleShowGrid() {
        showGrid = !showGrid;
    }

    function toggleSnapToGrid() {
        snapToGrid = !snapToGrid;
        if (snapToGrid) {
            showGrid = true;
        }
    }

    function resetBoard() {
        if (
            !window.confirm(
                "Återställ tavlan till standardlayout? Alla lokalt sparade ändringar försvinner.",
            )
        ) {
            return;
        }

        const { width, height } = getBoardSize();

        window.localStorage.removeItem(STORAGE_KEY);
        lastPersistedSnapshot = null;
        widgets = createInitialWidgets(width, height);
        setWidgetIdCounterFromWidgets(widgets);
        theme = "light";
        showGrid = false;
        snapToGrid = false;
        defaultLayout = true;
        selectedWidgetId = null;
        pointerDrag = null;
        addMenuOpen = false;
        settingsOpen = false;
        flushPersistedBoardState();
    }

    function closeMenus() {
        addMenuOpen = false;
        settingsOpen = false;
        if (fullscreenActive) scheduleFullscreenDockHide();
    }

    function toggleAddMenu() {
        addMenuOpen = !addMenuOpen;
        if (addMenuOpen) {
            // Ready by the time a widget is picked. Failures show in the widget.
            void Promise.allSettled([loadBodyTextWidget(), loadQrCodeWidget()]);
            settingsOpen = false;
            if (fullscreenActive) clearFullscreenDockTimeout();
        } else if (fullscreenActive) {
            scheduleFullscreenDockHide();
        }
    }

    function toggleSettings() {
        settingsOpen = !settingsOpen;
        if (settingsOpen) {
            addMenuOpen = false;
            if (fullscreenActive) clearFullscreenDockTimeout();
        } else if (fullscreenActive) {
            scheduleFullscreenDockHide();
        }
    }

    async function toggleFullscreen() {
        try {
            if (document.fullscreenElement) {
                await document.exitFullscreen();
                return;
            }

            await document.documentElement.requestFullscreen();
        } catch (error) {
            console.error("Fullscreen failed", error);
        }
    }

    function clearFullscreenDockTimeout() {
        if (fullscreenDockTimeoutId !== null) {
            window.clearTimeout(fullscreenDockTimeoutId);
            fullscreenDockTimeoutId = null;
        }
    }

    function scheduleFullscreenDockHide() {
        clearFullscreenDockTimeout();
        fullscreenDockTimeoutId = window.setTimeout(() => {
            if (!addMenuOpen && !settingsOpen) {
                fullscreenDockVisible = false;
            }
        }, FULLSCREEN_DOCK_HIDE_DELAY);
    }

    function handleFullscreenPointerMove(event: PointerEvent) {
        if (!fullscreenActive) return;

        const nearBottom = event.clientY > window.innerHeight - FULLSCREEN_DOCK_TRIGGER_ZONE;

        if (nearBottom) {
            fullscreenDockVisible = true;
            scheduleFullscreenDockHide();
        }
    }

    function handleFullscreenChange() {
        fullscreenActive = Boolean(document.fullscreenElement);

        if (!fullscreenActive) {
            fullscreenHintVisible = false;
            fullscreenDockVisible = false;
            clearFullscreenDockTimeout();
            return;
        }

        addMenuOpen = false;
        settingsOpen = false;
        fullscreenHintVisible = true;

        window.setTimeout(() => {
            if (document.fullscreenElement) {
                fullscreenHintVisible = false;
            }
        }, 2600);
    }

    function startPointerDrag(
        event: PointerEvent,
        id: string,
        corner?: ResizeCorner,
    ) {
        const widget = findWidget(id);
        if (!widget) return;

        pointerDrag = {
            id,
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            start: getView(widget),
            moved: false,
            corner,
        };
    }

    function handlePointerMove(event: PointerEvent) {
        if (!pointerDrag || event.pointerId !== pointerDrag.pointerId) return;

        const widget = findWidget(pointerDrag.id);
        if (!widget) return;

        const { start, corner } = pointerDrag;
        const dx = event.clientX - pointerDrag.startX;
        const dy = event.clientY - pointerDrag.startY;

        if (!pointerDrag.moved && dx === 0 && dy === 0) return;
        pointerDrag.moved = true;

        if (corner) {
            const next = resizeWidget({
                widget,
                start,
                corner,
                dx,
                dy,
                board: boardSize,
                snap: snapToGrid,
            });
            rebaseWidget(widget, next, boardSize);
            return;
        }

        const snap = snapToGrid ? snapToGridValue : (value: number) => value;

        rebaseWidget(
            widget,
            {
                ...start,
                x: clamp(snap(start.x + dx), 0, boardSize.width - start.w),
                y: clamp(snap(start.y + dy), 0, boardSize.height - start.h),
            },
            boardSize,
        );
    }

    function syncIntrinsicSize(
        id: string,
        size: { width: number; height: number },
    ) {
        const widget = findWidget(id);
        if (!widget) return;

        const constraints = widgetConstraints[widget.type];

        if (!constraints.autoWidth) return;

        const view = getView(widget);
        const nextW = clamp(
            size.width,
            constraints.minW,
            boardSize.width - view.x,
        );
        const nextH =
            widget.type === "text"
                ? Math.max(
                      view.scaleH,
                      Math.min(size.height, boardSize.height - view.y),
                  )
                : view.scaleH;

        if (Math.abs(view.w - nextW) < 1 && Math.abs(view.h - nextH) < 1) {
            return;
        }

        widget.w = nextW / view.scale;
        widget.h = nextH / view.scale;
    }

    function stopPointerDrag(event: PointerEvent) {
        if (event.pointerId === pointerDrag?.pointerId) pointerDrag = null;
    }

    function clearSelection() {
        if (pointerDrag) return;
        selectedWidgetId = null;
        addMenuOpen = false;
        settingsOpen = false;
    }

    function duplicateWidget(id: string) {
        const source = findWidget(id);
        if (!source) return;

        const offset = 20;
        const view = getView(source);
        const newId = nextWidgetId(source.type);
        const clone: WidgetInstance = {
            ...cloneWidgetInstance(source),
            id: newId,
            z: getTopZ() + 1,
        };

        rebaseWidget(
            clone,
            {
                ...view,
                x: clamp(view.x + offset, 0, boardSize.width - view.w),
                y: clamp(view.y + offset, 0, boardSize.height - view.h),
            },
            boardSize,
        );

        widgets = [...widgets, clone];
        defaultLayout = false;
        selectedWidgetId = newId;
    }

    function isEditableTarget(event: KeyboardEvent) {
        const target = event.target;
        if (!(target instanceof HTMLElement)) return false;
        if (target.closest('[contenteditable="true"]')) return true;
        if (target.closest('input, textarea, select')) return true;
        return false;
    }

    function handleKeyDown(event: KeyboardEvent) {
        if (isEditableTarget(event)) return;

        const mod = event.metaKey || event.ctrlKey;

        if ((event.key === 'Backspace' || event.key === 'Delete') && selectedWidgetId) {
            event.preventDefault();
            removeWidget(selectedWidgetId);
            return;
        }

        if (event.key === 'Escape') {
            if (addMenuOpen || settingsOpen) {
                closeMenus();
            } else if (selectedWidgetId) {
                selectedWidgetId = null;
            }
            return;
        }

        if (mod && event.code === 'KeyD' && selectedWidgetId) {
            event.preventDefault();
            duplicateWidget(selectedWidgetId);
            return;
        }

        if (event.key === 'f' && !mod) {
            event.preventDefault();
            toggleFullscreen();
            return;
        }
    }

    onMount(() => {
        let boardResizeObserver: ResizeObserver | null = null;

        preferences = loadPreferences();

        if (boardElement) {
            boardSize = getBoardSize();
            const persistedState = loadPersistedBoardState(boardSize);

            if (persistedState) {
                theme = persistedState.theme;
                showGrid =
                    persistedState.board.showGrid || persistedState.board.snapToGrid;
                snapToGrid = persistedState.board.snapToGrid;
                defaultLayout = persistedState.board.defaultLayout;
                widgets = persistedState.widgets;
            } else {
                defaultLayout = true;
                widgets = createInitialWidgets(
                    boardSize.width,
                    boardSize.height,
                );
            }

            setWidgetIdCounterFromWidgets(widgets);
            refreshBoardLibrary();
            tickClockAndTimers();
            boardResizeObserver = new ResizeObserver(() => {
                boardSize = getBoardSize();
            });
            boardResizeObserver.observe(boardElement);
        }

        storageReady = true;

        const handlePageHide = () => {
            flushPersistedBoardState();
        };

        // Catch up immediately when returning to a throttled tab instead of
        // waiting for the next interval tick.
        const handleVisibilityChange = () => {
            if (!document.hidden) handleTick();
        };

        const stopTicker = startTicker(handleTick, TICK_INTERVAL_MS);

        // After a reload with a running timer there has been no click yet.
        const handlePointerDown = () => {
            if (clockRunning) prepareSound();
        };

        window.addEventListener("pointerdown", handlePointerDown, {
            capture: true,
        });
        window.addEventListener("pointermove", handlePointerMove);
        window.addEventListener("pointermove", handleFullscreenPointerMove);
        window.addEventListener("pointerup", stopPointerDrag);
        window.addEventListener("pointercancel", stopPointerDrag);
        window.addEventListener("keydown", handleKeyDown, { capture: true });
        // `pagehide` also fires when the page enters the back/forward cache,
        // so it covers unload without the `beforeunload` bfcache penalty.
        window.addEventListener("pagehide", handlePageHide);
        document.addEventListener("fullscreenchange", handleFullscreenChange);
        document.addEventListener("visibilitychange", handleVisibilityChange);

        return () => {
            flushPersistedBoardState();
            stopTicker();
            clearFullscreenDockTimeout();
            window.removeEventListener("pointerdown", handlePointerDown, {
                capture: true,
            });
            window.removeEventListener("pointermove", handlePointerMove);
            window.removeEventListener("pointermove", handleFullscreenPointerMove);
            window.removeEventListener("pointerup", stopPointerDrag);
            window.removeEventListener("pointercancel", stopPointerDrag);
            window.removeEventListener("keydown", handleKeyDown, { capture: true });
            window.removeEventListener("pagehide", handlePageHide);
            document.removeEventListener(
                "fullscreenchange",
                handleFullscreenChange,
            );
            document.removeEventListener(
                "visibilitychange",
                handleVisibilityChange,
            );
            boardResizeObserver?.disconnect();
        };
    });
</script>

<svelte:head>
    <title>{themeConfig.pageTitle}</title>
    <meta name="description" content={themeConfig.metaDescription} />
</svelte:head>

<div class="screen-shell" data-theme={theme}>
    {#if !fullscreenActive || fullscreenDockVisible}
        <div
            class="dock-wrapper"
            class:dock-wrapper--fullscreen={fullscreenActive}
            role="group"
            aria-label="Verktygsfält"
            onpointerenter={() => { if (fullscreenActive) clearFullscreenDockTimeout(); }}
            onpointerleave={() => { if (fullscreenActive) scheduleFullscreenDockHide(); }}
        >
            <FloatingControls
                {theme}
                {addMenuOpen}
                {settingsOpen}
                {fullscreenActive}
                onToggleAddMenu={toggleAddMenu}
                onToggleSettings={toggleSettings}
                onToggleFullscreen={toggleFullscreen}
                onToggleTheme={toggleTheme}
            />
            {#if addMenuOpen || settingsOpen}
                <!-- svelte-ignore a11y_no_static_element_interactions -->
                <div class="menu-backdrop" onpointerdown={closeMenus}></div>
            {/if}
            <AddWidgetMenu open={addMenuOpen} entries={widgetMenuEntries} />
            <SettingsPanel
                open={settingsOpen}
                {theme}
                {showGrid}
                {snapToGrid}
                soundEnabled={preferences.soundEnabled}
                soundVolume={preferences.soundVolume}
                onToggleSound={toggleSound}
                onSoundVolumeChange={setSoundVolume}
                onTestSound={() => playChime(preferences.soundVolume)}
                libraryItems={boardLibraryItems}
                onExportBoard={exportBoard}
                onImportBoard={importBoard}
                onSaveScreen={() => saveCurrentBoard("screen")}
                onSaveTemplate={() => saveCurrentBoard("template")}
                onLoadLibraryItem={loadBoardFromLibrary}
                onDeleteLibraryItem={removeBoardFromLibrary}
                onResetBoard={resetBoard}
                onToggleTheme={toggleTheme}
                onToggleShowGrid={toggleShowGrid}
                onToggleSnapToGrid={toggleSnapToGrid}
            />
        </div>
    {/if}

    {#if fullscreenHintVisible}
        <div class="fullscreen-hint" role="status" aria-live="polite">
            Verktyg visas längst ner ↓
        </div>
    {/if}

    <main class="screen">
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <section
            class:grid-visible={showGrid}
            class="board"
            bind:this={boardElement}
            onpointerdown={clearSelection}
        >
            {#if showBoardGuide}
                <div class="empty-state">
                    <p class="empty-state-text">Lägg till widgets med knappen nedan</p>
                    <span class="empty-state-arrow" aria-hidden="true">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <path d="M12 5v14M19 12l-7 7-7-7" />
                        </svg>
                    </span>
                </div>
            {/if}

            {#each orderedWidgets as widget (widget.id)}
                {@const selected = selectedWidgetId === widget.id}
                {@const view = getView(widget)}
                {@const shell = {
                    x: view.x,
                    y: view.y,
                    w: view.w,
                    h: view.h,
                    z: widget.z,
                    selected,
                    onSelect: () => selectWidget(widget.id),
                    onMoveStart: (event: PointerEvent) =>
                        startPointerDrag(event, widget.id),
                    onResizeStart: (
                        event: PointerEvent,
                        corner: ResizeCorner,
                    ) => startPointerDrag(event, widget.id, corner),
                    onBringForward: () => moveWidgetLayer(widget.id, "forward"),
                    onSendBackward: () => moveWidgetLayer(widget.id, "backward"),
                    onDelete: () => removeWidget(widget.id),
                }}
                {@const onMeasure = (size: { width: number; height: number }) =>
                    syncIntrinsicSize(widget.id, size)}
                {@const scaleHeight = view.scaleH}

                {#if widget.type === "logo"}
                    <LogoWidget {...shell} src={activeLogo} />
                {:else if widget.type === "date"}
                    <DateWidget
                        {...shell}
                        {scaleHeight}
                        {onMeasure}
                        value={currentDate}
                    />
                {:else if widget.type === "digital"}
                    <DigitalClockWidget
                        {...shell}
                        {scaleHeight}
                        {onMeasure}
                        time={digitalTime}
                    />
                {:else if widget.type === "lcd"}
                    <LcdClockWidget
                        {...shell}
                        time={digitalTime}
                        seconds={now.getSeconds()}
                    />
                {:else if widget.type === "text"}
                    <TextWidget
                        {...shell}
                        {scaleHeight}
                        {onMeasure}
                        isDark={theme === "dark"}
                        value={widget.textValue ?? "Skriv rubrik"}
                        font={widget.textFont ??
                            themeConfig.textWidget.defaultFont}
                        background={widget.textBackground ??
                            themeConfig.textWidget.defaultBackground}
                        color={widget.textColor ??
                            themeConfig.textWidget.defaultColor}
                        fontLabels={themeConfig.textWidget.fontLabels}
                        backgroundLabels={themeConfig.textWidget
                            .backgroundLabels}
                        colorLabels={themeConfig.textWidget.colorLabels}
                        onToggleFont={() => toggleTextWidgetFont(widget.id)}
                        onBackgroundSelect={(background) =>
                            setTextWidgetBackground(widget.id, background)}
                        onColorSelect={(color) =>
                            setTextWidgetColor(widget.id, color)}
                        onValueChange={(value) =>
                            updateTextWidgetValue(widget.id, value)}
                    />
                {:else if widget.type === "analog"}
                    <AnalogClockWidget
                        {...shell}
                        {hourAngle}
                        {minuteAngle}
                        {secondAngle}
                    />
                {:else if widget.type === "lessonTimer"}
                    <LessonTimerWidget
                        {...shell}
                        durationMinutes={widget.lessonTimerDurationMinutes ??
                            60}
                        remainingSeconds={getWidgetRemainingSeconds(
                            widget,
                            now.getTime(),
                        )}
                        running={widget.lessonTimerRunning ?? false}
                        onDurationChange={(minutes) =>
                            setCountdownSeconds(widget.id, minutes * 60)}
                        onToggle={() => toggleCountdownWidget(widget.id)}
                        onReset={() => resetCountdownWidget(widget.id)}
                        onAddMinute={() => addCountdownMinute(widget.id)}
                        onRunUntil={(time) =>
                            runCountdownWidgetUntil(widget.id, time)}
                    />
                {:else if widget.type === "timer"}
                    {@const seconds = getWidgetRemainingSeconds(
                        widget,
                        now.getTime(),
                    )}
                    <TimerWidget
                        {...shell}
                        {seconds}
                        label={formatTimer(seconds)}
                        progress={(widget.timerDuration ?? 0) > 0
                            ? seconds / (widget.timerDuration ?? 1)
                            : 0}
                        running={widget.timerRunning ?? false}
                        onSetSeconds={(seconds) =>
                            setCountdownSeconds(widget.id, seconds)}
                        onToggle={() => toggleCountdownWidget(widget.id)}
                        onReset={() => resetCountdownWidget(widget.id)}
                        onAddMinute={() => addCountdownMinute(widget.id)}
                        onRunUntil={(time) =>
                            runCountdownWidgetUntil(widget.id, time)}
                    />
                {:else if widget.type === "bodyText"}
                    {#await loadBodyTextWidget() then { default: BodyTextWidget }}
                        <BodyTextWidget
                            {...shell}
                            resizing={pointerDrag?.id === widget.id &&
                                pointerDrag.corner !== undefined}
                            textScale={view.textScale}
                            isDark={theme === "dark"}
                            value={widget.textValue ?? "Skriv instruktioner här..."}
                            font={widget.bodyTextFont ??
                                themeConfig.bodyText.defaultFont}
                            background={widget.textBackground ??
                                themeConfig.textWidget.defaultBackground}
                            color={widget.textColor ??
                                themeConfig.textWidget.defaultColor}
                            fontLabels={themeConfig.bodyText.fontLabels}
                            fontFamilies={themeConfig.bodyText.fontFamilies}
                            backgroundLabels={themeConfig.textWidget
                                .backgroundLabels}
                            colorLabels={themeConfig.textWidget.colorLabels}
                            onValueChange={(value) =>
                                updateTextWidgetValue(widget.id, value)}
                            onBackgroundSelect={(background) =>
                                setBodyTextWidgetBackground(widget.id, background)}
                            onColorSelect={(color) =>
                                setBodyTextWidgetColor(widget.id, color)}
                        />
                    {:catch}
                        <WidgetLoadError {...shell} title="Brödtext" />
                    {/await}
                {:else if widget.type === "stopwatch"}
                    <StopwatchWidget
                        {...shell}
                        startTime={widget.stopwatchStartTime ?? null}
                        accumulated={widget.stopwatchAccumulated ?? 0}
                        running={widget.stopwatchRunning ?? false}
                        laps={widget.stopwatchLaps ?? []}
                        onToggle={() => toggleStopwatch(widget.id)}
                        onReset={() => resetStopwatch(widget.id)}
                        onLap={() => lapStopwatch(widget.id)}
                    />
                {:else if widget.type === "qrcode"}
                    {#await loadQrCodeWidget() then { default: QrCodeWidget }}
                        <QrCodeWidget
                            {...shell}
                            value={widget.qrValue ?? ""}
                            onValueChange={(value) =>
                                updateQrValue(widget.id, value)}
                        />
                    {:catch}
                        <WidgetLoadError {...shell} title="QR-kod" />
                    {/await}
                {:else if widget.type === "trelson"}
                    <TrelsonWidget
                        {...shell}
                        pins={widget.trelsonPins ?? defaultTrelsonPins}
                        onPinChange={(field, value) =>
                            updateTrelsonPin(widget.id, field, value)}
                    />
                {/if}
            {/each}
        </section>
    </main>
</div>

<style>
    .screen-shell {
        position: relative;
        width: 100%;
        height: 100svh;
        overflow: hidden;
        background: var(--bg-bottom);
        color: var(--text);
    }

    .screen-shell::after {
        content: "";
        position: absolute;
        inset: 0;
        background:
            radial-gradient(
                ellipse 80% 60% at 15% 85%,
                color-mix(in srgb, var(--brand-primary-300) 16%, transparent),
                transparent 70%
            ),
            radial-gradient(
                ellipse 60% 50% at 85% 20%,
                color-mix(in srgb, var(--brand-warm-300) 10%, transparent),
                transparent 70%
            );
        pointer-events: none;
        z-index: 0;
    }

    .fullscreen-hint {
        position: fixed;
        left: 50%;
        bottom: 4.5rem;
        z-index: 22;
        transform: translateX(-50%);
        padding: 0.6rem 1rem;
        border: 1px solid var(--border);
        border-radius: 0.65rem;
        background: var(--hint-surface);
        color: var(--text);
        font-size: 0.85rem;
        font-weight: 700;
        letter-spacing: 0.01em;
        box-shadow: var(--shadow);
        pointer-events: none;
    }

    .screen {
        position: relative;
        z-index: 1;
        width: 100%;
        height: 100%;
        padding: 0;
        box-sizing: border-box;
        overflow: hidden;
    }

    .board {
        position: relative;
        width: 100%;
        height: 100%;
        overflow: hidden;
    }

    .board.grid-visible::before {
        content: "";
        position: absolute;
        inset: 0;
        pointer-events: none;
        background-image:
            linear-gradient(
                to right,
                transparent calc(50% - 1px),
                color-mix(in srgb, var(--text) 22%, transparent) calc(50% - 1px),
                color-mix(in srgb, var(--text) 22%, transparent) calc(50% + 1px),
                transparent calc(50% + 1px)
            ),
            linear-gradient(
                to bottom,
                transparent calc(50% - 1px),
                color-mix(in srgb, var(--text) 22%, transparent) calc(50% - 1px),
                color-mix(in srgb, var(--text) 22%, transparent) calc(50% + 1px),
                transparent calc(50% + 1px)
            ),
            linear-gradient(
                to right,
                color-mix(in srgb, var(--text) 8%, transparent) 1px,
                transparent 1px
            ),
            linear-gradient(
                to bottom,
                color-mix(in srgb, var(--text) 8%, transparent) 1px,
                transparent 1px
            );
        background-size:
            100% 100%,
            100% 100%,
            16px 16px,
            16px 16px;
        opacity: 0.55;
    }

    .dock-wrapper {
        display: contents;
    }

    .menu-backdrop {
        position: fixed;
        inset: 0;
        z-index: 18;
    }

    .dock-wrapper--fullscreen {
        display: block;
        position: fixed;
        bottom: 0;
        left: 0;
        right: 0;
        z-index: 18;
        pointer-events: none;
        animation: dock-fade-in 220ms ease both;
    }

    .dock-wrapper--fullscreen :global(*) {
        pointer-events: auto;
    }

    @keyframes dock-fade-in {
        from {
            opacity: 0;
            transform: translateY(0.5rem);
        }
        to {
            opacity: 1;
            transform: translateY(0);
        }
    }

    .empty-state {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.75rem;
        padding-top: 12vh;
        pointer-events: none;
    }

    .empty-state-text {
        margin: 0;
        font-weight: 700;
        font-size: 1.1rem;
        letter-spacing: 0.02em;
        color: color-mix(in srgb, var(--text) 38%, transparent);
    }

    .empty-state-arrow {
        display: block;
        width: 1.6rem;
        height: 1.6rem;
        color: color-mix(in srgb, var(--text) 28%, transparent);
        animation: empty-bounce 2s ease-in-out infinite;
    }

    @keyframes empty-bounce {
        0%, 100% { transform: translateY(0); }
        50% { transform: translateY(0.4rem); }
    }
</style>
