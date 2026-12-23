<script lang="ts">
	import { tick } from 'svelte';
	import { getCurrentScheduleIndex, type ScheduleRow } from '$lib/board';
	import EditToggle from './EditToggle.svelte';
	import type { WidgetShellProps } from './shellProps';
	import WidgetShell from './WidgetShell.svelte';

	type Props = WidgetShellProps & {
		rows: ScheduleRow[];
		now: Date;
		onChange: (rows: ScheduleRow[]) => void;
		/** Sorts by time and drops empty rows. */
		onDone: () => void;
	};

	let { rows, now, onChange, onDone, ...shell }: Props = $props();

	let editing = $state(false);
	let editorElement = $state<HTMLDivElement | null>(null);
	const isEmpty = $derived(rows.length === 0);
	const showEditor = $derived(shell.selected && (editing || isEmpty));
	const currentIndex = $derived(getCurrentScheduleIndex(rows, now));
	const longest = $derived(Math.max(14, ...rows.map((row) => row.text.length)));
	const fontSize = $derived(
		`clamp(0.8rem, min(${100 / (Math.max(3, rows.length) * 1.9)}cqh, ${100 / ((longest + 7) * 0.58)}cqw), 3.5rem)`
	);

	function updateRow(index: number, change: Partial<ScheduleRow>) {
		onChange(rows.map((row, i) => (i === index ? { ...row, ...change } : { ...row })));
	}

	async function addRow() {
		onChange([...rows.map((row) => ({ ...row })), { time: '', text: '' }]);
		await tick();
		editorElement?.querySelector<HTMLInputElement>('.row:last-of-type input')?.focus();
	}

	let wasEditing = false;
	$effect(() => {
		if (!shell.selected) editing = false;
		else if (isEmpty) editing = true;

		if (wasEditing && !editing) onDone();
		wasEditing = editing;
	});
</script>

<WidgetShell title="Lektionsplan" fillHeight {...shell}>
	{#snippet toolbarActions()}
		<EditToggle bind:editing />
	{/snippet}

	{#if showEditor}
		<div class="editor" bind:this={editorElement}>
			{#each rows as row, index}
				<div class="row">
					<input
						type="time"
						aria-label={`Tid för rad ${index + 1}`}
						value={row.time}
						onchange={(event) => updateRow(index, { time: event.currentTarget.value })}
					/>
					<input
						type="text"
						aria-label={`Innehåll på rad ${index + 1}`}
						placeholder="Genomgång"
						value={row.text}
						oninput={(event) => updateRow(index, { text: event.currentTarget.value })}
						onkeydown={(event) => {
							if (event.key === 'Enter' && index === rows.length - 1) void addRow();
						}}
					/>
					<button
						class="remove"
						type="button"
						aria-label={`Ta bort rad ${index + 1}`}
						onclick={() => onChange(rows.filter((_, i) => i !== index).map((row) => ({ ...row })))}
					>
						×
					</button>
				</div>
			{/each}
			<button class="add" type="button" onclick={addRow}>+ Lägg till rad</button>
		</div>
	{:else if isEmpty}
		<p class="hint">Klicka för att planera lektionen</p>
	{:else}
		<div class="plan">
			<ol style:font-size={fontSize}>
				{#each rows as row, index}
					<li
						class:past={index < currentIndex}
						class:current={index === currentIndex}
						aria-current={index === currentIndex ? 'step' : undefined}
					>
						<time>{row.time}</time>
						<span>{row.text}</span>
					</li>
				{/each}
			</ol>
		</div>
	{/if}
</WidgetShell>

<style>
	.plan {
		height: 100%;
		overflow-y: auto;
		container-type: size;
		touch-action: pan-y;
	}

	ol {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		grid-template-columns: 3.4em minmax(0, 1fr);
		gap: 0.4em;
		padding: 0.25em 0.45em;
		border-radius: 0.35em;
		color: var(--text);
		line-height: 1.3;
	}

	li.past {
		opacity: 0.45;
	}

	li.current {
		background: color-mix(in srgb, var(--brand-primary-500) 18%, transparent);
		font-weight: 700;
	}

	time {
		color: var(--muted);
		font-variant-numeric: tabular-nums;
	}

	li.current time {
		color: inherit;
	}

	li span {
		overflow-wrap: anywhere;
	}

	.hint {
		display: grid;
		place-items: center;
		height: 100%;
		margin: 0;
		color: var(--muted);
		font-weight: 600;
	}

	.editor {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
		height: 100%;
		overflow-y: auto;
		touch-action: pan-y;
	}

	.row {
		display: flex;
		gap: 0.35rem;
	}

	input,
	button {
		height: 2rem;
		box-sizing: border-box;
		padding: 0 0.5rem;
		border: 1px solid var(--border);
		border-radius: 0.45rem;
		background: var(--surface-soft);
		color: var(--text);
		font: inherit;
		font-size: 0.85rem;
	}

	:global(.screen-shell[data-theme='dark']) input {
		color-scheme: dark;
	}

	input[type='text'] {
		flex: 1;
		min-width: 0;
	}

	button {
		flex-shrink: 0;
		cursor: pointer;
	}

	.add {
		align-self: flex-start;
		font-weight: 700;
	}
</style>
