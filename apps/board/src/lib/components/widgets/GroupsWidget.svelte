<script lang="ts">
	import { parseNames, type GroupMode } from '$lib/board';
	import EditToggle from './EditToggle.svelte';
	import NameListEditor from './NameListEditor.svelte';
	import type { WidgetShellProps } from './shellProps';
	import WidgetShell from './WidgetShell.svelte';

	type Props = WidgetShellProps & {
		nameList: string;
		mode: GroupMode;
		number: number;
		groups: string[][];
		onNameListChange: (value: string) => void;
		onGroupingChange: (mode: GroupMode, number: number) => void;
		onMakeGroups: () => void;
	};

	let {
		nameList,
		mode,
		number,
		groups,
		onNameListChange,
		onGroupingChange,
		onMakeGroups,
		...shell
	}: Props = $props();

	const names = $derived(parseNames(nameList));
	let editing = $state(false);
	const showEditor = $derived(shell.selected && (editing || names.length === 0));

	// Close to the proportions of the widget, so the text can be as large as possible.
	const columns = $derived(
		Math.max(1, Math.min(groups.length, Math.round(Math.sqrt((groups.length * shell.w) / shell.h))))
	);
	const rows = $derived(Math.ceil(groups.length / columns));
	const lines = $derived(Math.max(1, ...groups.map((group) => group.length)) + 1.4);
	const longest = $derived(Math.max(7, ...names.map((name) => name.length)));
	const fontSize = $derived(
		`clamp(0.7rem, min(${100 / (rows * lines * 1.45)}cqh, ${100 / (columns * longest * 0.72)}cqw), 3rem)`
	);

	$effect(() => {
		if (!shell.selected) editing = false;
		else if (names.length === 0) editing = true;
	});
</script>

<WidgetShell title="Grupper" fillHeight {...shell}>
	{#snippet toolbarActions()}
		<EditToggle bind:editing label="Namn" />
	{/snippet}

	<div class="layout">
		{#if showEditor}
			<NameListEditor value={nameList} onChange={onNameListChange} />
		{:else}
			<div class="groups" style:--columns={columns} style:--group-font={fontSize}>
				{#each groups as group, index}
					<section>
						<h3>Grupp {index + 1}</h3>
						<ul>
							{#each group as name}
								<li>{name}</li>
							{/each}
						</ul>
					</section>
				{:else}
					<p class="hint">
						{names.length === 0
							? 'Klicka för att lägga till namn'
							: `${names.length} namn redo att delas in`}
					</p>
				{/each}
			</div>
		{/if}

		{#if names.length > 0 && (shell.selected || groups.length === 0)}
			<div class="controls">
				<select
					aria-label="Sätt att dela in"
					value={mode}
					onchange={(event) => onGroupingChange(event.currentTarget.value as GroupMode, number)}
				>
					<option value="count">Antal grupper</option>
					<option value="size">Högst per grupp</option>
				</select>
				<input
					type="number"
					min="1"
					max="40"
					aria-label={mode === 'count' ? 'Antal grupper' : 'Högst antal per grupp'}
					value={number}
					onchange={(event) => onGroupingChange(mode, event.currentTarget.valueAsNumber)}
				/>
				<button
					type="button"
					onclick={() => {
						editing = false;
						onMakeGroups();
					}}
				>
					{groups.length > 0 ? 'Slumpa igen' : 'Slumpa grupper'}
				</button>
			</div>
		{/if}
	</div>
</WidgetShell>

<style>
	.layout {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
		height: 100%;
	}

	.groups {
		display: grid;
		flex: 1;
		grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
		gap: 0.5rem;
		min-height: 0;
		overflow-y: auto;
		container-type: size;
		touch-action: pan-y;
	}

	section {
		padding: 0.4em 0.6em;
		border-radius: 0.5rem;
		background: color-mix(in srgb, var(--brand-primary-500) 10%, transparent);
		font-size: var(--group-font);
		line-height: 1.25;
	}

	h3 {
		margin: 0 0 0.15em;
		color: var(--muted);
		font-size: 0.75em;
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		overflow-wrap: anywhere;
		font-weight: 600;
	}

	.hint {
		grid-column: 1 / -1;
		place-self: center;
		margin: 0;
		color: var(--muted);
		font-weight: 600;
	}

	.controls {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}

	select,
	input,
	button {
		height: 2rem;
		box-sizing: border-box;
		padding: 0 0.6rem;
		border: 1px solid var(--border);
		border-radius: 0.45rem;
		background: var(--surface-soft);
		color: var(--text);
		font: inherit;
		font-size: 0.85rem;
		font-weight: 600;
	}

	input {
		width: 4rem;
	}

	button {
		border-color: transparent;
		background: var(--brand-primary-700);
		color: white;
		cursor: pointer;
	}
</style>
