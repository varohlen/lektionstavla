<script lang="ts">
	import { parseNames } from '$lib/board';

	type Props = { value: string; onChange: (value: string) => void };

	let { value, onChange }: Props = $props();

	const count = $derived(parseNames(value).length);
</script>

<label>
	<span>Ett namn per rad{count > 0 ? ` · ${count} namn` : ''}</span>
	<textarea
		{value}
		placeholder={'Alva\nBilal\nCecilia'}
		spellcheck="false"
		oninput={(event) => onChange(event.currentTarget.value)}
	></textarea>
</label>
<p>Namnen sparas bara i den här webbläsaren, men följer med om du exporterar tavlan.</p>

<style>
	label {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 0.3rem;
		min-height: 0;
	}

	span,
	p {
		margin: 0;
		color: var(--muted);
		font-size: 0.75rem;
		font-weight: 600;
	}

	p {
		font-weight: 400;
	}

	textarea {
		flex: 1;
		min-height: 3rem;
		padding: 0.5rem;
		box-sizing: border-box;
		border: 1px solid var(--border);
		border-radius: 0.5rem;
		background: var(--surface-soft);
		color: var(--text);
		font: inherit;
		font-size: 0.95rem;
		line-height: 1.4;
		resize: none;
		touch-action: pan-y;
	}
</style>
