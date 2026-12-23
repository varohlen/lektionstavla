<script lang="ts">
	type Props = { editing: boolean; label?: string };

	let { editing = $bindable(), label = 'Redigera' }: Props = $props();
</script>

<button type="button" aria-pressed={editing} onclick={() => (editing = !editing)}>
	{editing ? 'Klar' : label}
</button>

<style>
	button {
		height: 1.7rem;
		padding: 0 0.6rem;
		border: 1px solid color-mix(in srgb, var(--brand-primary-500) 18%, var(--border));
		border-radius: 0.4rem;
		background: color-mix(in srgb, var(--brand-primary-500) 5%, var(--surface-soft));
		color: var(--text);
		font: inherit;
		font-size: 0.8rem;
		font-weight: 700;
		white-space: nowrap;
		cursor: pointer;
	}

	button:hover,
	button[aria-pressed='true'] {
		background: color-mix(in srgb, var(--brand-primary-500) 14%, var(--surface-soft));
	}
</style>
