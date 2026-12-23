<script lang="ts">
	import { onDestroy } from 'svelte';
	import { isTooLoud, smoothNoiseLevel } from '$lib/board';
	import { startMicrophone, type Microphone } from '$lib/device/microphone';
	import type { WidgetShellProps } from './shellProps';
	import WidgetShell from './WidgetShell.svelte';

	type Props = WidgetShellProps & {
		/** 0–100 */
		limit: number;
		onLimitChange: (limit: number) => void;
	};

	let { limit, onLimitChange, ...shell }: Props = $props();

	let microphone = $state.raw<Microphone | null>(null);
	let starting = $state(false);
	let level = $state(0);
	let tooLoud = $state(false);
	let problem = $state('');
	let destroyed = false;

	const problems: Record<string, string> = {
		NotAllowedError: 'Webbläsaren får inte använda mikrofonen. Tillåt den i adressfältet.',
		NotFoundError: 'Det finns ingen mikrofon på datorn.'
	};

	function handleLevel(next: number) {
		level = smoothNoiseLevel(level, next);
		tooLoud = isTooLoud(level, limit, tooLoud);
	}

	async function start() {
		starting = true;
		problem = '';
		level = 0;
		tooLoud = false;

		try {
			const started = await startMicrophone(handleLevel, () => {
				microphone = null;
				problem = 'Mikrofonen kopplades bort.';
			});
			// The widget may be gone by the time the question is answered.
			if (destroyed) started.stop();
			else microphone = started;
		} catch (error) {
			console.warn('Could not start the microphone', error);
			const name = error instanceof DOMException ? error.name : '';
			problem = problems[name] ?? 'Det gick inte att starta mikrofonen.';
		} finally {
			starting = false;
		}
	}

	function stop() {
		microphone?.stop();
		microphone = null;
	}

	onDestroy(() => {
		destroyed = true;
		stop();
	});
</script>

<WidgetShell title="Ljudmätare" fillHeight {...shell}>
	<div class="noise">
		{#if microphone}
			<p class="status" class:too-loud={tooLoud} role="status">{tooLoud ? 'För högt' : 'Lagom'}</p>
			<div
				class="bar"
				class:too-loud={tooLoud}
				role="meter"
				aria-label="Ljudnivå"
				aria-valuemin="0"
				aria-valuemax="100"
				aria-valuenow={Math.round(level)}
			>
				<span class="level" style={`transform:scaleX(${level / 100})`}></span>
				<span class="limit" style={`left:${limit}%`}></span>
			</div>
			{#if shell.selected}
				<div class="controls">
					<label>
						Gräns
						<input
							type="range"
							min="10"
							max="95"
							value={limit}
							oninput={(event) => onLimitChange(event.currentTarget.valueAsNumber)}
						/>
					</label>
					<button type="button" onclick={stop}>Stäng av</button>
				</div>
			{/if}
		{:else}
			<div class="off">
				<button class="start" type="button" disabled={starting} onclick={start}>
					Starta mikrofonen
				</button>
				{#if problem}
					<p class="problem" role="alert">{problem}</p>
				{:else}
					<p class="note">Ljudet spelas inte in och lämnar inte datorn.</p>
				{/if}
			</div>
		{/if}
	</div>
</WidgetShell>

<style>
	.noise {
		--calm: #3ecf6a;
		--loud: #f04352;

		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: min(6cqh, 0.9rem);
		height: 100%;
		container-type: size;
	}

	.status {
		flex-shrink: 0;
		margin: 0;
		overflow: hidden;
		color: var(--text);
		font-size: min(16cqw, 32cqh);
		font-weight: 700;
		/* Room for the tail of the g. */
		line-height: 1.25;
		text-align: center;
		white-space: nowrap;
	}

	/* Leaves room for the controls on a small widget. */
	.noise:has(.controls) .status {
		font-size: min(16cqw, 25cqh);
	}

	.status.too-loud {
		color: var(--loud);
	}

	.bar {
		position: relative;
		height: 22cqh;
		border-radius: 0.5rem;
		background: color-mix(in srgb, var(--text) 12%, transparent);
		overflow: hidden;
	}

	.level {
		position: absolute;
		inset: 0;
		background: var(--calm);
		transform-origin: left;
		transition:
			transform 100ms linear,
			background 200ms ease;
	}

	.bar.too-loud .level {
		background: var(--loud);
	}

	.limit {
		position: absolute;
		top: 0;
		bottom: 0;
		width: 4px;
		margin-left: -2px;
		background: var(--text);
	}

	.controls {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}

	label {
		display: flex;
		flex: 1;
		align-items: center;
		gap: 0.6rem;
		min-width: 0;
		color: var(--muted);
		font-size: 0.85rem;
		font-weight: 700;
	}

	input {
		flex: 1;
		min-width: 0;
		accent-color: var(--brand-primary-500);
	}

	.off {
		display: grid;
		gap: 0.6rem;
		justify-items: center;
		text-align: center;
	}

	.off p {
		margin: 0;
		color: var(--muted);
		font-size: 0.85rem;
	}

	.off .problem {
		color: var(--text);
		font-weight: 600;
	}

	button {
		padding: 0.4rem 0.8rem;
		border: 1px solid var(--border);
		border-radius: 0.45rem;
		background: var(--surface-soft);
		color: var(--text);
		font: inherit;
		font-size: 0.85rem;
		font-weight: 700;
		cursor: pointer;
	}

	.start {
		border-color: transparent;
		background: var(--brand-primary-700);
		color: white;
		font-size: 1rem;
	}

	.start:disabled {
		opacity: 0.6;
		cursor: default;
	}
</style>
