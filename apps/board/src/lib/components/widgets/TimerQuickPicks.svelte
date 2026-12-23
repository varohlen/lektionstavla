<script lang="ts">
	import type { runCountdownUntil } from '$lib/board';

	type Props = {
		onSetMinutes: (minutes: number) => void;
		onAddMinute: () => void;
		onRunUntil: (time: string) => ReturnType<typeof runCountdownUntil>;
	};

	let { onSetMinutes, onAddMinute, onRunUntil }: Props = $props();

	const minuteChoices = [5, 10, 15];
	const errorTexts = {
		invalid: 'Skriv en tid',
		passed: 'Tiden har passerat',
		'too-long': 'Högst 2 timmar'
	};

	let time = $state('');
	let errorText = $state('');

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		const problem = onRunUntil(time);
		errorText = problem ? errorTexts[problem] : '';
	}
</script>

<div class="quick-picks" role="group" aria-label="Snabbval">
	<span class="minutes">
		{#each minuteChoices as minutes}
			<button type="button" aria-label={`Ställ på ${minutes} minuter`} onclick={() => onSetMinutes(minutes)}>
				{minutes}
			</button>
		{/each}
		<button type="button" aria-label="Lägg till en minut" onclick={onAddMinute}>+1</button>
		<span class="unit">min</span>
	</span>

	<form onsubmit={handleSubmit}>
		<label>
			<span class="unit">till</span>
			<input
				type="time"
				aria-label="Räkna ner till klockan"
				bind:value={time}
				oninput={() => (errorText = '')}
			/>
		</label>
		<button type="submit" aria-label="Starta nedräkning till klockslaget">Starta</button>
		{#if errorText}
			<span class="error" role="alert">{errorText}</span>
		{/if}
	</form>
</div>

<style>
	.quick-picks,
	.minutes,
	form,
	label {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		white-space: nowrap;
	}

	.quick-picks {
		flex-wrap: wrap;
		column-gap: 0.6rem;
	}

	form {
		position: relative;
	}

	button,
	input {
		height: 1.7rem;
		box-sizing: border-box;
		padding: 0 0.45rem;
		border: 1px solid color-mix(in srgb, var(--brand-primary-500) 18%, var(--border));
		border-radius: 0.4rem;
		background: color-mix(in srgb, var(--brand-primary-500) 5%, var(--surface-soft));
		color: var(--text);
		font: inherit;
		font-size: 0.8rem;
		font-weight: 700;
	}

	button {
		min-width: 1.9rem;
		cursor: pointer;
	}

	button:hover {
		background: color-mix(in srgb, var(--brand-primary-500) 14%, var(--surface-soft));
	}

	:global(.screen-shell[data-theme='dark']) input {
		color-scheme: dark;
	}

	.unit {
		color: var(--muted);
		font-size: 0.75rem;
		font-weight: 700;
	}

	/* On top of the toolbar, so the toolbar keeps its width and place. */
	.error {
		position: absolute;
		bottom: calc(100% + 0.6rem);
		right: 0;
		padding: 0.3rem 0.5rem;
		border: 1px solid var(--border);
		border-radius: 0.4rem;
		background: var(--surface);
		box-shadow: var(--shadow);
		color: var(--brand-danger-600);
		font-size: 0.75rem;
		font-weight: 700;
	}
</style>
