<script lang="ts">
	import { prepareImage, type PreparedImage } from '$lib/device/image';
	import type { WidgetShellProps } from './shellProps';
	import WidgetShell from './WidgetShell.svelte';

	type Props = WidgetShellProps & {
		src: string | undefined;
		onImage: (image: PreparedImage) => void;
	};

	let { src, onImage, ...shell }: Props = $props();

	let fileInput = $state<HTMLInputElement | null>(null);
	let status = $state<'idle' | 'loading' | 'failed'>('idle');

	async function handleFile(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const file = input.files?.[0];
		if (!file) return;

		status = 'loading';
		try {
			onImage(await prepareImage(file));
			status = 'idle';
		} catch (error) {
			console.warn('Failed to read image', error);
			status = 'failed';
		}
		// Lets the same file be picked again.
		input.value = '';
	}
</script>

<WidgetShell title="Bild" fillHeight chrome={!src} {...shell}>
	{#snippet toolbarActions()}
		{#if src}
			<button class="change" type="button" onclick={() => fileInput?.click()}>Byt bild</button>
		{/if}
	{/snippet}

	{#if src}
		<img {src} alt="" draggable="false" />
	{:else}
		<div class="empty">
			<button type="button" disabled={status === 'loading'} onclick={() => fileInput?.click()}>
				{status === 'loading' ? 'Läser in…' : 'Välj bild'}
			</button>
		</div>
	{/if}
	{#if status === 'failed'}
		<p role="alert">Bilden kunde inte läsas. Prova JPG eller PNG.</p>
	{/if}

	<input bind:this={fileInput} type="file" accept="image/*" hidden onchange={handleFile} />
</WidgetShell>

<style>
	img {
		display: block;
		width: 100%;
		height: 100%;
		border-radius: 0.5rem;
		object-fit: contain;
	}

	.empty {
		display: grid;
		place-items: center;
		height: 100%;
	}

	button {
		padding: 0.5rem 0.9rem;
		border: 1px solid var(--border);
		border-radius: 0.5rem;
		background: var(--surface-soft);
		color: var(--text);
		font: inherit;
		font-size: 0.9rem;
		font-weight: 700;
		cursor: pointer;
	}

	.change {
		height: 1.7rem;
		padding: 0 0.6rem;
		font-size: 0.8rem;
		white-space: nowrap;
	}

	p {
		position: absolute;
		inset: auto 0.5rem 0.5rem;
		margin: 0;
		padding: 0.4rem 0.6rem;
		border-radius: 0.4rem;
		background: var(--surface);
		color: var(--brand-danger-600);
		font-size: 0.8rem;
		font-weight: 600;
	}
</style>
