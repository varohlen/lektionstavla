<script lang="ts">
	import { onDestroy } from 'svelte';
	import { parseNames } from '$lib/board';
	import EditToggle from './EditToggle.svelte';
	import NameListEditor from './NameListEditor.svelte';
	import type { WidgetShellProps } from './shellProps';
	import WidgetShell from './WidgetShell.svelte';

	type Props = WidgetShellProps & {
		nameList: string;
		current: string | undefined;
		remaining: string[] | undefined;
		onNameListChange: (value: string) => void;
		onDraw: () => void;
		onRestart: () => void;
	};

	let { nameList, current, remaining, onNameListChange, onDraw, onRestart, ...shell }: Props =
		$props();

	const ROLL_STEP_MS = 70;
	const ROLL_STEPS = 10;

	const names = $derived(parseNames(nameList));
	const left = $derived(remaining?.length ?? names.length);
	let editing = $state(false);
	const showEditor = $derived(shell.selected && (editing || names.length === 0));
	/** Name flashing by before the drawn one is shown. */
	let rolling = $state<string | null>(null);
	let rollTimer: number | undefined;

	function draw() {
		window.clearInterval(rollTimer);
		onDraw();

		if (names.length < 3 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

		let step = 0;
		const showNext = () => {
			rolling = step < ROLL_STEPS ? names[Math.floor(Math.random() * names.length)] : null;
			if (rolling === null) window.clearInterval(rollTimer);
			step += 1;
		};
		showNext();
		rollTimer = window.setInterval(showNext, ROLL_STEP_MS);
	}

	$effect(() => {
		// Keep the editor open while the first names are typed, close it afterwards.
		if (!shell.selected) editing = false;
		else if (names.length === 0) editing = true;
	});

	onDestroy(() => window.clearInterval(rollTimer));
</script>

<WidgetShell title="Slumpa elev" fillHeight {...shell}>
	{#snippet toolbarActions()}
		<EditToggle bind:editing label="Namn" />
	{/snippet}

	<div class="picker">
		{#if showEditor}
			<NameListEditor value={nameList} onChange={onNameListChange} />
		{:else}
			<p class="name" class:rolling={rolling !== null} aria-live="polite" aria-busy={rolling !== null}>
				{#if names.length === 0}
					<span class="hint">Klicka för att lägga till namn</span>
				{:else}
					{rolling ?? current ?? '?'}
				{/if}
			</p>
			{#if names.length > 0}
				<div class="actions">
					<button class="draw" type="button" onclick={draw}>Slumpa</button>
					<span class="left">{left} av {names.length} kvar</span>
					{#if remaining}
						<button class="restart" type="button" onclick={onRestart}>Börja om</button>
					{/if}
				</div>
			{/if}
		{/if}
	</div>
</WidgetShell>

<style>
	.picker {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		height: 100%;
		container-type: size;
	}

	.name {
		display: grid;
		flex: 1;
		place-items: center;
		min-height: 0;
		margin: 0;
		overflow: hidden;
		color: var(--text);
		font-size: min(17cqw, 40cqh);
		font-weight: 700;
		line-height: 1.05;
		text-align: center;
		overflow-wrap: anywhere;
	}

	.name.rolling {
		opacity: 0.45;
	}

	.hint {
		color: var(--muted);
		font-size: 1rem;
		font-weight: 600;
	}

	.actions {
		display: flex;
		align-items: center;
		gap: min(3cqw, 1rem);
		font-size: clamp(0.8rem, min(5cqw, 9cqh), 1.6rem);
	}

	button {
		padding: 0.35em 0.8em;
		border: 1px solid var(--border);
		border-radius: 0.4em;
		background: var(--surface-soft);
		color: var(--text);
		font: inherit;
		font-weight: 700;
		cursor: pointer;
	}

	.draw {
		border-color: transparent;
		background: var(--brand-primary-700);
		color: white;
	}

	.restart {
		margin-left: auto;
		color: var(--muted);
	}

	.left {
		color: var(--muted);
		font-size: 0.85em;
		font-weight: 600;
	}
</style>
