<script lang="ts">
	import { tick } from 'svelte';
	import { fly } from 'svelte/transition';
	import {
		LinkTooLongError,
		type BoardLibrary,
		type BoardLibraryItemKind,
		type BoardLibraryItemV1,
		type SharedBoard
	} from '$lib/board';

	type Props = {
		open: boolean;
		library: BoardLibrary;
		onOpenItem: (id: string) => void;
		onShare: () => Promise<SharedBoard>;
		onExport: () => void;
		onImport: (file: File) => void;
	};

	let { open, library, onOpenItem, onShare, onExport, onImport }: Props = $props();

	let importInput = $state<HTMLInputElement | null>(null);
	let renameInput = $state<HTMLInputElement | null>(null);
	let newName = $state('');
	let renaming = $state<{ id: string; name: string } | null>(null);
	let message = $state<{ text: string; failed: boolean } | null>(null);

	const current = $derived(library.current);
	const groups = $derived(
		[
			{ kind: 'screen', title: 'Tavlor', note: '' },
			{ kind: 'template', title: 'Mallar', note: 'Öppnas som en kopia. Mallen ändras inte.' }
		]
			.map((group) => ({
				...group,
				items: library.items.filter((item) => item.kind === group.kind)
			}))
			.filter((group) => group.items.length > 0)
	);

	$effect(() => {
		if (!open) {
			renaming = null;
			message = null;
		}
	});

	function formatDate(date: string) {
		return new Date(date).toLocaleDateString('sv-SE');
	}

	/** Shows how it went, so nobody believes a lesson was saved when it was not. */
	async function attempt(action: () => Promise<void>, done: string, failure: string) {
		try {
			await action();
			message = { text: done, failed: false };
		} catch (error) {
			console.warn(failure, error);
			message = { text: failure, failed: true };
		}
	}

	async function saveAs(kind: BoardLibraryItemKind) {
		const word = kind === 'template' ? 'Mall' : 'Tavla';
		const name = newName.trim() || `${word} ${formatDate(new Date().toISOString())}`;

		await attempt(
			async () => {
				await library.saveAs(name, kind);
				newName = '';
			},
			`”${name}” är sparad.`,
			'Det gick inte att spara tavlan.'
		);
	}

	function saveCurrent(name: string) {
		return attempt(
			() => library.saveCurrent(),
			`Ändringarna i ”${name}” är sparade.`,
			'Det gick inte att spara ändringarna.'
		);
	}

	async function startRename(item: BoardLibraryItemV1) {
		renaming = { id: item.id, name: item.name };
		await tick();
		renameInput?.select();
	}

	async function finishRename() {
		if (!renaming) return;

		const { id, name } = renaming;
		renaming = null;
		const unchanged = library.items.find((item) => item.id === id)?.name === name.trim();
		if (!name.trim() || unchanged) return;

		await attempt(
			() => library.rename(id, name.trim()),
			'Namnet är ändrat.',
			'Det gick inte att ändra namnet.'
		);
	}

	async function remove(item: BoardLibraryItemV1) {
		if (!window.confirm(`Ta bort ”${item.name}”? Det går inte att ångra.`)) return;

		await attempt(
			() => library.remove(item.id),
			`”${item.name}” är borttagen.`,
			'Det gick inte att ta bort tavlan.'
		);
	}

	async function copyLink() {
		let shared: SharedBoard;
		try {
			shared = await onShare();
		} catch (error) {
			console.warn('Failed to create link', error);
			const text =
				error instanceof LinkTooLongError
					? 'Tavlan är för stor för en länk. Exportera den till en fil i stället.'
					: 'Det gick inte att skapa en länk. Exportera tavlan till en fil i stället.';
			message = { text, failed: true };
			return;
		}

		const { url, omitted } = shared;
		const note = omitted.length > 0 ? ` Följer inte med: ${omitted.join(', ')}.` : '';
		try {
			await navigator.clipboard.writeText(url);
			message = { text: `Länken är kopierad.${note}`, failed: false };
		} catch {
			// The browser refuses, for example when the school has blocked it.
			window.prompt(`Kopiera länken.${note}`, url);
		}
	}

	function handleImport(event: Event & { currentTarget: HTMLInputElement }) {
		const file = event.currentTarget.files?.[0];
		if (file) onImport(file);
		event.currentTarget.value = '';
	}
</script>

{#if open}
	<div class="panel" transition:fly={{ y: 8, duration: 150 }}>
		<p class="panel-title">Tavlor</p>

		{#if current}
			<div class="current">
				<p>Öppen: <strong>{current.name}</strong></p>
				<button class="primary" type="button" onclick={() => saveCurrent(current.name)}>
					Spara ändringar
				</button>
			</div>
		{/if}

		<form
			class="save"
			onsubmit={(event) => {
				event.preventDefault();
				void saveAs('screen');
			}}
		>
			<input
				type="text"
				aria-label="Namn på den nya tavlan"
				placeholder="Namn, till exempel Ma 7B tisdag"
				maxlength="80"
				bind:value={newName}
			/>
			<div class="save-buttons">
				<button class:primary={!current} type="submit">Spara som ny tavla</button>
				<button type="button" onclick={() => saveAs('template')}>Spara som mall</button>
			</div>
		</form>

		<p class="message" class:failed={message?.failed} role="status">{message?.text ?? ''}</p>

		{#each groups as group (group.kind)}
			<section>
				<h2>{group.title}</h2>
				{#if group.note}<p class="note">{group.note}</p>{/if}
				<ul>
					{#each group.items as item (item.id)}
						<li>
							{#if renaming?.id === item.id}
								<input
									bind:this={renameInput}
									bind:value={renaming.name}
									class="rename"
									type="text"
									maxlength="80"
									aria-label={`Nytt namn på ${item.name}`}
									onblur={finishRename}
									onkeydown={(event) => {
										if (event.key === 'Enter') void finishRename();
										if (event.key === 'Escape') renaming = null;
									}}
								/>
							{:else}
								<button
									class="open"
									class:is-current={item.id === current?.id}
									type="button"
									onclick={() => onOpenItem(item.id)}
								>
									<span>{item.name}</span>
									<small>{formatDate(item.updatedAt)}</small>
								</button>
								<button
									class="icon"
									type="button"
									aria-label={`Byt namn på ${item.name}`}
									title="Byt namn"
									onclick={() => startRename(item)}
								>
									<svg viewBox="0 0 24 24" aria-hidden="true">
										<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4" />
									</svg>
								</button>
								<button
									class="icon icon--danger"
									type="button"
									aria-label={`Ta bort ${item.name}`}
									title="Ta bort"
									onclick={() => remove(item)}
								>
									<svg viewBox="0 0 24 24" aria-hidden="true">
										<path
											d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"
										/>
									</svg>
								</button>
							{/if}
						</li>
					{/each}
				</ul>
			</section>
		{:else}
			<p class="note">Du har inga sparade tavlor än.</p>
		{/each}

		<div class="file">
			<button class="link" type="button" onclick={copyLink}>Kopiera länk till tavlan</button>
			<p class="note">
				Den som har länken får en egen kopia. Namnlistor, bilder och Trelson-koder följer aldrig med.
			</p>
			<button type="button" onclick={onExport}>Exportera till fil</button>
			<button type="button" onclick={() => importInput?.click()}>Importera från fil</button>
			<p class="note">
				Tavlorna sparas bara i den här webbläsaren. Exportera för att flytta dem till en annan
				dator. Om du öppnar fel tavla kan du ångra.
			</p>
		</div>

		<input
			bind:this={importInput}
			type="file"
			accept="application/json,.json"
			hidden
			onchange={handleImport}
		/>
	</div>
{/if}

<style>
	.panel {
		position: fixed;
		bottom: 4.2rem;
		left: 50%;
		transform: translateX(-50%);
		z-index: 19;
		width: min(28rem, calc(100vw - 2rem));
		max-height: calc(100vh - 6rem);
		overflow-y: auto;
		padding: 1rem 1.1rem;
		box-sizing: border-box;
		border: 1px solid var(--border);
		border-radius: 0.85rem;
		background: var(--surface);
		box-shadow: var(--shadow);
		color: var(--text);
		font-size: 0.88rem;
	}

	.panel-title,
	h2 {
		margin: 0 0 0.85rem;
		color: var(--muted);
		font-size: 0.78rem;
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	h2 {
		margin-bottom: 0.4rem;
		font-size: 0.7rem;
	}

	section,
	.file {
		padding: 0.75rem 0 0;
	}

	.current {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		margin-bottom: 0.75rem;
		padding-bottom: 0.75rem;
		border-bottom: 1px solid var(--border);
	}

	.current p {
		min-width: 0;
		margin: 0;
		overflow-wrap: anywhere;
	}

	.current button {
		flex-shrink: 0;
	}

	.save {
		display: grid;
		gap: 0.4rem;
	}

	.save-buttons,
	.file {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 0.4rem;
	}

	.file .link,
	.file .note {
		grid-column: 1 / -1;
	}

	.file .note {
		margin: 0.2rem 0 0.4rem;
	}

	ul {
		display: grid;
		gap: 0.35rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: flex;
		gap: 0.35rem;
	}

	button,
	input[type='text'] {
		min-width: 0;
		padding: 0.55rem 0.7rem;
		box-sizing: border-box;
		border: 1px solid var(--border);
		border-radius: 0.5rem;
		background: var(--surface-soft);
		color: var(--text);
		font: inherit;
		font-weight: 600;
	}

	button {
		cursor: pointer;
		transition:
			background 120ms ease,
			border-color 120ms ease;
	}

	button:hover {
		border-color: color-mix(in srgb, var(--brand-primary-500) 22%, var(--border));
		background: color-mix(in srgb, var(--brand-primary-500) 8%, var(--surface-soft));
	}

	button.primary {
		border-color: transparent;
		background: var(--brand-primary-700);
		color: white;
	}

	button.primary:hover {
		background: color-mix(in srgb, var(--brand-primary-700) 88%, black);
	}

	.open,
	.rename {
		flex: 1;
	}

	.open {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 0.6rem;
		text-align: left;
	}

	.open span {
		min-width: 0;
		overflow-wrap: anywhere;
	}

	.open.is-current {
		border-color: var(--brand-primary-500);
	}

	small,
	.note {
		color: var(--muted);
		font-size: 0.75rem;
		font-weight: 400;
		line-height: 1.4;
	}

	small {
		white-space: nowrap;
	}

	.note {
		margin: 0 0 0.4rem;
	}

	.message {
		min-height: 1.2em;
		margin: 0.4rem 0 0;
		color: var(--muted);
		font-size: 0.8rem;
		font-weight: 600;
	}

	.message.failed {
		color: var(--brand-danger-600);
	}

	.icon {
		display: inline-flex;
		align-items: center;
		padding: 0.5rem;
		color: var(--muted);
	}

	.icon svg {
		width: 0.95rem;
		height: 0.95rem;
		fill: none;
		stroke: currentColor;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 1.8;
	}

	.icon--danger:hover {
		border-color: color-mix(in srgb, var(--brand-danger-600) 35%, var(--border));
		background: color-mix(in srgb, var(--brand-danger-600) 8%, var(--surface-soft));
		color: var(--brand-danger-600);
	}
</style>
