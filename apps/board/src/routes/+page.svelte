<script lang="ts">
	import { browser } from '$app/environment';
	import { afterNavigate, replaceState } from '$app/navigation';
	import {
		Board,
		BoardLibrary,
		createShareLink,
		defaultPreferences,
		enabledWidgetTypes,
		getMissingWidgetTypes,
		isPortableBoardDocumentV1,
		isShareHash,
		loadBoard,
		loadPreferences,
		readShareHash,
		saveBoard,
		savePreferences,
		widgetDefinitions,
		type BoardThemeMode,
		type OpenOptions,
		type PortableBoardDocumentV1,
		type Preferences
	} from '$lib/board';
	import AddWidgetMenu from '$lib/components/AddWidgetMenu.svelte';
	import BoardsPanel from '$lib/components/BoardsPanel.svelte';
	import BoardWidget from '$lib/components/BoardWidget.svelte';
	import FloatingControls, { type DockMenu } from '$lib/components/FloatingControls.svelte';
	import SettingsPanel from '$lib/components/SettingsPanel.svelte';
	import { preloadWidgets } from '$lib/components/widgets/lazy';
	import { playChime, unlockAudio } from '$lib/device/chime';
	import { Fullscreen } from '$lib/device/fullscreen.svelte';
	import { startTicker } from '$lib/device/ticker';
	import { createWakeLock } from '$lib/device/wakeLock';
	import { config as themeConfig } from '$lib/theme';
	import { config as variantConfig } from '$lib/variant';
	import { onMount } from 'svelte';

	const SAVE_DELAY_MS = 180;
	/** Often enough that timers never skip a second or finish late. */
	const TICK_INTERVAL_MS = 250;

	const board = new Board(readInitialTheme());
	const library = new BoardLibrary(board);
	const fullscreen = new Fullscreen(() => openMenu !== null);

	let boardElement = $state<HTMLElement | null>(null);
	let openMenu = $state<DockMenu | null>(null);
	let preferences = $state<Preferences>({ ...defaultPreferences });
	let saveFailed = $state(false);
	/**
	 * False until the saved board has been read in the browser. The server knows
	 * neither the board nor the local time, so it renders no widgets.
	 */
	let ready = $state(false);
	let firstVisit = false;
	let libraryLoaded = Promise.resolve();

	const keepScreenOn = $derived(fullscreen.active || board.clockRunning);
	const widgetMenuEntries = $derived(
		enabledWidgetTypes.map((type) => ({
			key: type,
			label: variantConfig.widgets[type].label,
			count: board.widgets.filter((widget) => widget.type === type).length,
			...variantConfig.widgets[type].readiness,
			onAdd: () => board.add(type)
		}))
	);

	/** The inline script in app.html has already applied the stored theme. */
	function readInitialTheme(): BoardThemeMode {
		if (!browser) return 'light';
		const shell = document.querySelector<HTMLElement>('.screen-shell');
		return shell?.dataset.theme === 'dark' ? 'dark' : 'light';
	}

	function measureBoard() {
		const rect = boardElement?.getBoundingClientRect();
		if (rect?.width && rect.height) board.size = { width: rect.width, height: rect.height };
	}

	// --- Saving ---------------------------------------------------------------

	function save() {
		if (ready) saveFailed = !saveBoard(board.toPersisted());
	}

	$effect(() => {
		if (!ready) return;

		// Reading the whole board here makes the effect run on every change.
		const snapshot = board.toPersisted();
		const timeout = window.setTimeout(() => {
			saveFailed = !saveBoard(snapshot);
		}, SAVE_DELAY_MS);

		return () => window.clearTimeout(timeout);
	});

	// --- Opening and sharing ----------------------------------------------------

	function openBoard(document: PortableBoardDocumentV1, options: OpenOptions = {}) {
		if (!board.open(document, options)) {
			window.alert('Tavlan innehåller inga widgets som stöds här.');
			return;
		}

		closeMenu();
		const missing = getMissingWidgetTypes(document, enabledWidgetTypes);
		if (missing.length > 0) {
			const names = missing.map((type) => widgetDefinitions[type]?.label ?? type).join(', ');
			const copy = options.libraryId ? ' Den är öppnad som en kopia. Den sparade tavlan ändras inte.' : '';
			window.alert(`Tavlan är öppen, men vissa widgets kan inte visas här: ${names}.${copy}`);
		}
	}

	async function openFromLibrary(id: string) {
		try {
			const item = await library.read(id);
			if (!item) {
				window.alert('Den sparade tavlan finns inte längre.');
				return;
			}
			const libraryId = item.kind === 'screen' ? item.id : null;
			openBoard(item.board, { libraryId, allowEmpty: true });
		} catch (error) {
			console.warn('Failed to open board from library', error);
			window.alert('Det gick inte att läsa den sparade tavlan.');
		}
	}

	async function importBoard(file: File) {
		try {
			const document = JSON.parse(await file.text()) as unknown;
			if (isPortableBoardDocumentV1(document)) {
				openBoard(document);
				return;
			}
		} catch (error) {
			console.warn('Failed to import board', error);
		}
		window.alert('Filen är inte en tavla från Lektionstavla.');
	}

	function exportBoard() {
		const json = JSON.stringify(board.toPortable(library.current?.name), null, 2);
		const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
		const anchor = document.createElement('a');
		anchor.href = url;
		anchor.download = `lektionstavla-board-${new Date().toISOString().slice(0, 10)}.json`;
		document.body.append(anchor);
		anchor.click();
		anchor.remove();
		URL.revokeObjectURL(url);
	}

	/** Opens the board in the address, if someone followed a shared link. */
	async function openSharedBoard() {
		const { hash } = window.location;
		if (!isShareHash(hash)) return;

		const document = await readShareHash(hash);
		// It may drop a wrong link to a saved board, which undo would otherwise bring back.
		await libraryLoaded;
		// Otherwise a reload would open the shared board again, over later changes.
		replaceState('/', {});

		if (!document) {
			window.alert('Länken är trasig. Be om en ny, eller om tavlan som fil.');
			return;
		}
		const untouched = firstVisit && board.defaultLayout && !board.canUndo;
		if (
			!untouched &&
			!window.confirm('Öppna den delade tavlan i stället för din? Du kan ångra efteråt.')
		) {
			return;
		}
		openBoard(document);
	}

	function resetBoard() {
		if (!window.confirm('Rensa tavlan och börja om från startlayouten? Du kan ångra efteråt.')) {
			return;
		}
		board.reset();
		closeMenu();
	}

	// --- Sound --------------------------------------------------------------------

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

	function handleTick() {
		if (board.tick().length > 0 && preferences.soundEnabled) playChime(preferences.soundVolume);
	}

	// --- Menus and keyboard ---------------------------------------------------------

	function closeMenu() {
		openMenu = null;
		fullscreen.hideDockLater();
	}

	function toggleMenu(menu: DockMenu) {
		if (openMenu === menu) {
			closeMenu();
			return;
		}

		openMenu = menu;
		fullscreen.keepDock();
		// Ready by the time a widget is picked.
		if (menu === 'widgets') preloadWidgets();
	}

	function handleBoardPointerDown() {
		if (board.drag) return;
		board.selectedId = null;
		openMenu = null;
	}

	function isEditable(target: EventTarget | null) {
		return (
			target instanceof HTMLElement &&
			target.closest('[contenteditable="true"], input, textarea, select') !== null
		);
	}

	function handleKeyDown(event: KeyboardEvent) {
		if (isEditable(event.target)) return;

		const key = event.key.toLowerCase();
		const selectedId = board.selectedId;

		if (event.metaKey || event.ctrlKey) {
			if (key === 'z' && event.shiftKey) board.redo();
			else if (key === 'z') board.undo();
			else if (key === 'y') board.redo();
			else if (key === 'd' && selectedId) board.duplicate(selectedId);
			else return;
		} else if ((key === 'backspace' || key === 'delete') && selectedId) {
			board.remove(selectedId);
		} else if (key === 'escape') {
			if (openMenu) closeMenu();
			else board.selectedId = null;
			return;
		} else if (key === 'f') {
			void fullscreen.toggle();
		} else {
			return;
		}

		event.preventDefault();
	}

	// ----------------------------------------------------------------------------------

	$effect(() => {
		const wakeLock = createWakeLock();
		$effect(() => wakeLock.setWanted(keepScreenOn));
		return () => wakeLock.destroy();
	});

	async function loadLibrary() {
		try {
			await library.refresh();
			library.dropWrongLink();
		} catch (error) {
			console.warn('Failed to load board library', error);
			// The link cannot be checked, and a wrong one could replace a saved board.
			board.libraryId = null;
		}
	}

	// Runs after `onMount`, so the board from the last visit can be undone back to.
	afterNavigate(() => void openSharedBoard());

	onMount(() => {
		preferences = loadPreferences();
		measureBoard();
		const stored = loadBoard();
		firstVisit = stored === null;
		board.resume(stored);
		// Timers that ended while the page was closed finish without a sound.
		board.tick();
		ready = true;
		libraryLoaded = loadLibrary();

		const resizeObserver = new ResizeObserver(measureBoard);
		if (boardElement) resizeObserver.observe(boardElement);
		const stopTicker = startTicker(handleTick, TICK_INTERVAL_MS);

		return () => {
			save();
			stopTicker();
			resizeObserver.disconnect();
			fullscreen.destroy();
		};
	});
</script>

<svelte:head>
	<title>{themeConfig.pageTitle}</title>
	<meta name="description" content={themeConfig.metaDescription} />
</svelte:head>

<!--
	`pagehide` also fires when the page enters the back/forward cache, so it
	covers unload without the `beforeunload` penalty. After a reload with a
	running timer there has been no click yet, so any click prepares the sound.
-->
<svelte:window
	onpagehide={save}
	onhashchange={openSharedBoard}
	onkeydowncapture={handleKeyDown}
	onpointerdowncapture={() => {
		if (board.clockRunning) prepareSound();
	}}
	onpointermove={(event) => {
		board.moveDrag(event);
		fullscreen.handlePointerMove(event);
	}}
	onpointerup={(event) => board.endDrag(event)}
	onpointercancel={(event) => board.endDrag(event)}
/>
<!-- Catches up at once when returning to a throttled tab. -->
<svelte:document
	onvisibilitychange={() => {
		if (!document.hidden) handleTick();
	}}
	onfullscreenchange={() => {
		openMenu = null;
		fullscreen.handleChange();
	}}
/>

<div class="screen-shell" data-theme={board.theme}>
	{#if !fullscreen.active || fullscreen.dockVisible}
		<div
			class="dock-wrapper"
			class:dock-wrapper--fullscreen={fullscreen.active}
			role="group"
			aria-label="Verktygsfält"
			onpointerenter={() => fullscreen.keepDock()}
			onpointerleave={() => fullscreen.hideDockLater()}
		>
			<FloatingControls
				theme={board.theme}
				{openMenu}
				canUndo={board.canUndo}
				canRedo={board.canRedo}
				fullscreenActive={fullscreen.active}
				onToggleMenu={toggleMenu}
				onUndo={() => board.undo()}
				onRedo={() => board.redo()}
				onToggleFullscreen={() => fullscreen.toggle()}
				onToggleTheme={() => board.toggleTheme()}
			/>
			{#if openMenu}
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div class="menu-backdrop" onpointerdown={closeMenu}></div>
			{/if}
			<AddWidgetMenu open={openMenu === 'widgets'} entries={widgetMenuEntries} />
			<BoardsPanel
				open={openMenu === 'boards'}
				{library}
				onOpenItem={openFromLibrary}
				onShare={() => createShareLink(board.toPortable(), window.location.origin)}
				onExport={exportBoard}
				onImport={importBoard}
			/>
			<SettingsPanel
				open={openMenu === 'settings'}
				showGrid={board.showGrid}
				snapToGrid={board.snapToGrid}
				soundEnabled={preferences.soundEnabled}
				soundVolume={preferences.soundVolume}
				onToggleSound={toggleSound}
				onSoundVolumeChange={setSoundVolume}
				onTestSound={() => playChime(preferences.soundVolume)}
				onResetBoard={resetBoard}
				onToggleShowGrid={() => (board.showGrid = !board.showGrid)}
				onToggleSnapToGrid={() => board.toggleSnapToGrid()}
			/>
		</div>
	{/if}

	{#if fullscreen.hintVisible}
		<div class="fullscreen-hint" role="status" aria-live="polite">Verktyg visas längst ner ↓</div>
	{/if}

	{#if saveFailed}
		<div class="save-warning" role="alert">
			Tavlan får inte plats i webbläsarens minne, så de senaste ändringarna sparas inte. Ta bort en
			bild eller exportera tavlan till en fil.
		</div>
	{/if}

	<main class="screen">
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<section
			class:grid-visible={board.showGrid}
			class="board"
			bind:this={boardElement}
			onpointerdown={handleBoardPointerDown}
		>
			{#if ready && (board.widgets.length === 0 || board.defaultLayout)}
				<div class="empty-state">
					<p class="empty-state-text">Lägg till widgets med knappen nedan</p>
					<span class="empty-state-arrow" aria-hidden="true">
						<svg
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
						>
							<path d="M12 5v14M19 12l-7 7-7-7" />
						</svg>
					</span>
				</div>
			{/if}

			{#each board.ordered as widget (widget.id)}
				<BoardWidget {board} {widget} onCountdownStart={prepareSound} />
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

    .save-warning {
        position: fixed;
        top: 1rem;
        left: 50%;
        z-index: 22;
        width: min(34rem, calc(100vw - 2rem));
        padding: 0.7rem 1rem;
        box-sizing: border-box;
        transform: translateX(-50%);
        border: 1px solid var(--brand-danger-600);
        border-radius: 0.65rem;
        background: var(--surface);
        color: var(--text);
        font-size: 0.88rem;
        font-weight: 600;
        box-shadow: var(--shadow);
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
