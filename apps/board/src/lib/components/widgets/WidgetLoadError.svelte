<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import WidgetShell from './WidgetShell.svelte';

	let props: Omit<ComponentProps<typeof WidgetShell>, 'children'> = $props();
</script>

<WidgetShell {...props}>
	<p>Widgeten kunde inte laddas. Kontrollera anslutningen och ladda om sidan.</p>
</WidgetShell>

<style>
	p {
		margin: 0;
		color: var(--muted);
		font-size: 0.9rem;
	}
</style>
