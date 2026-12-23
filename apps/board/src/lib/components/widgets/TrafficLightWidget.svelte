<script lang="ts">
	import { TRAFFIC_LIGHT_COLORS, type TrafficLightColor } from '$lib/board';
	import EditToggle from './EditToggle.svelte';
	import type { WidgetShellProps } from './shellProps';
	import WidgetShell from './WidgetShell.svelte';

	type Props = WidgetShellProps & {
		value: TrafficLightColor;
		labels: Record<TrafficLightColor, string>;
		onChange: (color: TrafficLightColor) => void;
		onLabelChange: (color: TrafficLightColor, label: string) => void;
	};

	let { value, labels, onChange, onLabelChange, ...shell }: Props = $props();

	const colorNames = { red: 'Rött', yellow: 'Gult', green: 'Grönt' };
	let editing = $state(false);

	$effect(() => {
		if (!shell.selected) editing = false;
	});
</script>

<WidgetShell title="Trafikljus" fillHeight {...shell}>
	{#snippet toolbarActions()}
		<EditToggle bind:editing label="Texter" />
	{/snippet}

	<div class="traffic-light">
		<div class="lamps" role="radiogroup" aria-label="Trafikljus">
			{#each TRAFFIC_LIGHT_COLORS as color}
				<button
					class="lamp lamp--{color}"
					type="button"
					role="radio"
					aria-checked={value === color}
					aria-label={`${colorNames[color]}: ${labels[color]}`}
					onclick={() => onChange(color)}
				></button>
			{/each}
		</div>

		{#if editing}
			<div class="editor">
				{#each TRAFFIC_LIGHT_COLORS as color}
					<input
						type="text"
						maxlength="60"
						aria-label={`Text för ${colorNames[color].toLowerCase()}`}
						value={labels[color]}
						oninput={(event) => onLabelChange(color, event.currentTarget.value)}
					/>
				{/each}
			</div>
		{:else}
			<p aria-live="polite">{labels[value]}</p>
		{/if}
	</div>
</WidgetShell>

<style>
	.traffic-light {
		display: flex;
		align-items: center;
		gap: 1rem;
		height: 100%;
		container-type: size;
	}

	.lamps {
		--lamp-size: min(29cqh, 26cqw);

		display: grid;
		flex-shrink: 0;
		gap: calc(var(--lamp-size) * 0.1);
		padding: calc(var(--lamp-size) * 0.1);
		border-radius: var(--lamp-size);
		background: #20222b;
	}

	.lamp {
		width: var(--lamp-size);
		height: var(--lamp-size);
		padding: 0;
		border: none;
		border-radius: 50%;
		background: var(--lamp);
		opacity: 0.2;
		cursor: pointer;
		transition: opacity 160ms ease;
	}

	.lamp:hover {
		opacity: 0.45;
	}

	.lamp[aria-checked='true'] {
		opacity: 1;
		box-shadow: 0 0 calc(var(--lamp-size) * 0.14) color-mix(in srgb, var(--lamp) 70%, transparent);
	}

	.lamp--red {
		--lamp: #f04352;
	}

	.lamp--yellow {
		--lamp: #f9c440;
	}

	.lamp--green {
		--lamp: #3ecf6a;
	}

	p {
		flex: 1;
		min-width: 0;
		margin: 0;
		color: var(--text);
		font-size: min(11cqw, 28cqh);
		font-weight: 700;
		line-height: 1.1;
		overflow-wrap: break-word;
	}

	.editor {
		display: flex;
		flex: 1;
		flex-direction: column;
		justify-content: space-around;
		min-width: 0;
		height: 100%;
	}

	input {
		width: 100%;
		padding: 0.4rem 0.5rem;
		box-sizing: border-box;
		border: 1px solid var(--border);
		border-radius: 0.45rem;
		background: var(--surface-soft);
		color: var(--text);
		font: inherit;
		font-size: 0.9rem;
	}
</style>
