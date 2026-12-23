<script module lang="ts">
	export type DockMenu = "widgets" | "boards" | "settings";
</script>

<script lang="ts">
	import { fly } from "svelte/transition";

	type Theme = 'light' | 'dark';

	type Props = {
		theme: Theme;
		openMenu: DockMenu | null;
		canUndo: boolean;
		canRedo: boolean;
		fullscreenActive: boolean;
		onToggleMenu: (menu: DockMenu) => void;
		onUndo: () => void;
		onRedo: () => void;
		onToggleFullscreen: () => void;
		onToggleTheme: () => void;
	};

	let {
		theme,
		openMenu,
		canUndo,
		canRedo,
		fullscreenActive,
		onToggleMenu,
		onUndo,
		onRedo,
		onToggleFullscreen,
		onToggleTheme
	}: Props = $props();
</script>

<div class="dock" transition:fly={{ y: 12, duration: 180 }}>
	<button
		class:active={openMenu === "widgets"}
		class="dock-button"
		type="button"
		aria-label="Lägg till widget"
		aria-expanded={openMenu === "widgets"}
		onclick={() => onToggleMenu("widgets")}
	>
		<svg viewBox="0 0 24 24" aria-hidden="true">
			<path d="M12 5v14M5 12h14" />
		</svg>
		<span class="dock-label">Widgets</span>
	</button>

	<button
		class:active={openMenu === "boards"}
		class="dock-button"
		type="button"
		aria-label="Sparade tavlor"
		aria-expanded={openMenu === "boards"}
		onclick={() => onToggleMenu("boards")}
	>
		<svg viewBox="0 0 24 24" aria-hidden="true">
			<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
		</svg>
		<span class="dock-label">Tavlor</span>
	</button>

	<span class="dock-divider"></span>

	<button
		class="dock-button dock-button--icon"
		type="button"
		aria-label="Ångra"
		title="Ångra (Ctrl+Z)"
		disabled={!canUndo}
		onclick={onUndo}
	>
		<svg viewBox="0 0 24 24" aria-hidden="true">
			<path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />
		</svg>
	</button>
	<button
		class="dock-button dock-button--icon"
		type="button"
		aria-label="Gör om"
		title="Gör om (Ctrl+Skift+Z)"
		disabled={!canRedo}
		onclick={onRedo}
	>
		<svg viewBox="0 0 24 24" aria-hidden="true">
			<path d="m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" />
		</svg>
	</button>

	<span class="dock-divider"></span>

	<button
		class="dock-button dock-button--icon"
		type="button"
		aria-label={theme === "light" ? "Byt till mörkt tema" : "Byt till ljust tema"}
		onclick={onToggleTheme}
	>
		<span class="theme-icon" class:theme-icon--dark={theme === "dark"}>
			{#if theme === "light"}
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<circle cx="12" cy="12" r="4" />
					<path d="M12 2v2.5M12 19.5V22M4.93 4.93l1.77 1.77M17.3 17.3l1.77 1.77M2 12h2.5M19.5 12H22M4.93 19.07l1.77-1.77M17.3 6.7l1.77-1.77" />
				</svg>
			{:else}
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
				</svg>
			{/if}
		</span>
	</button>

	<span class="dock-divider"></span>

	<button
		class:active={openMenu === "settings"}
		class="dock-button"
		type="button"
		aria-label="Inställningar"
		aria-expanded={openMenu === "settings"}
		onclick={() => onToggleMenu("settings")}
	>
		<svg viewBox="0 0 24 24" aria-hidden="true">
			<path
				d="M10.3 3.1h3.4l.5 2a7.4 7.4 0 0 1 1.5.6l1.8-1 2.4 2.4-1 1.8c.2.5.5 1 .6 1.5l2 .5v3.4l-2 .5a7.4 7.4 0 0 1-.6 1.5l1 1.8-2.4 2.4-1.8-1a7.4 7.4 0 0 1-1.5.6l-.5 2h-3.4l-.5-2a7.4 7.4 0 0 1-1.5-.6l-1.8 1-2.4-2.4 1-1.8a7.4 7.4 0 0 1-.6-1.5l-2-.5v-3.4l2-.5a7.4 7.4 0 0 1 .6-1.5l-1-1.8 2.4-2.4 1.8 1a7.4 7.4 0 0 1 1.5-.6z"
			/>
			<circle cx="12" cy="12" r="2.7" />
		</svg>
		<span class="dock-label">Inställningar</span>
	</button>

	<span class="dock-divider"></span>

	<button
		class:active={fullscreenActive}
		class="dock-button"
		type="button"
		aria-label={fullscreenActive ? "Lämna helskärm" : "Visa i helskärm"}
		onclick={onToggleFullscreen}
	>
		<svg viewBox="0 0 24 24" aria-hidden="true">
			{#if fullscreenActive}
				<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" />
			{:else}
				<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" />
				<path d="M8 8 4 4M16 8l4-4M8 16l-4 4M16 16l4 4" />
			{/if}
		</svg>
		<span class="dock-label">{fullscreenActive ? "Avsluta" : "Helskärm"}</span>
	</button>
</div>

<style>
	.dock {
		position: fixed;
		bottom: 1rem;
		left: 50%;
		transform: translateX(-50%);
		z-index: 20;
		display: flex;
		align-items: center;
		gap: 0.25rem;
		padding: 0.45rem 0.6rem;
		border: 1px solid var(--border);
		border-radius: 0.85rem;
		background: var(--surface);
		box-shadow: var(--shadow);
	}

	.dock-divider {
		width: 1px;
		height: 1.6rem;
		background: var(--border);
		margin: 0 0.15rem;
	}

	.dock-button {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.5rem 0.75rem;
		border: 1px solid transparent;
		border-radius: 0.55rem;
		background: transparent;
		color: var(--muted);
		font: inherit;
		font-size: 0.82rem;
		font-weight: 600;
		cursor: pointer;
		transition: background 120ms ease, color 120ms ease, border-color 120ms ease, transform 80ms ease;
	}

	.dock-button:disabled {
		opacity: 0.35;
		cursor: default;
	}

	.dock-button:hover:not(:disabled) {
		background: color-mix(in srgb, var(--text) 5%, transparent);
		color: var(--text);
	}

	.dock-button:active {
		transform: scale(0.96);
	}

	.dock-button.active {
		background: color-mix(in srgb, var(--brand-primary-500) 12%, var(--surface-soft));
		border-color: color-mix(in srgb, var(--brand-primary-500) 22%, transparent);
		color: var(--text);
	}

	.dock-button svg {
		width: 1.1rem;
		height: 1.1rem;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.8;
		flex-shrink: 0;
	}

	.dock-label {
		line-height: 1;
	}

	.dock-button--icon {
		padding: 0.5rem 0.55rem;
	}

	/* The icons are enough where the names do not fit. */
	@media (max-width: 44rem) {
		.dock-label {
			display: none;
		}

		.dock-button {
			padding: 0.5rem;
		}
	}

	.theme-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		transition: transform 300ms ease;
	}

	.theme-icon--dark {
		transform: rotate(-30deg);
	}

	.theme-icon svg {
		width: 1.1rem;
		height: 1.1rem;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.8;
	}
</style>
