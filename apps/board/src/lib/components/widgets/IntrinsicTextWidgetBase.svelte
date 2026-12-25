<script lang="ts">
	import type { ResizeCorner } from '$lib/board';
	import { onMount } from 'svelte';
	import WidgetShell from './WidgetShell.svelte';
	import { getIntrinsicTextMetrics } from './intrinsicTextMetrics';

	type Props = {
		title: string;
		x: number;
		y: number;
		w: number;
		h: number;
		z: number;
		selected: boolean;
		value: string;
		scaleHeight?: number;
		fontFamily?: string;
		fontWeight?: number | string;
		lineHeight?: string;
		letterSpacing?: string;
		offsetX?: string;
		offsetY?: string;
		color?: string;
		background?: string;
		borderRadius?: string;
		editable?: boolean;
		ariaLabel?: string;
		multiline?: boolean;
		toolbarActions?: import('svelte').Snippet<
			[{ horizontal: 'left' | 'right'; vertical: 'top' | 'bottom' }]
		>;
		onSelect: () => void;
		onMoveStart: (event: PointerEvent) => void;
		onResizeStart: (event: PointerEvent, corner: ResizeCorner) => void;
		onBringForward: () => void;
		onSendBackward: () => void;
		onDelete?: () => void;
		onMeasure: (size: { width: number; height: number }) => void;
		onInput?: (value: string) => void;
		onBlur?: (value: string, element: HTMLDivElement) => void;
	};

	let {
		title,
		x,
		y,
		w,
		h,
		z,
		selected,
		value,
		scaleHeight = h,
		fontFamily = 'var(--font-body)',
		fontWeight = 700,
		lineHeight = '0.92',
		letterSpacing = '-0.035em',
		offsetX = '0px',
		offsetY = '0px',
		color = 'var(--text)',
		background = 'transparent',
		borderRadius = '0px',
		editable = false,
		ariaLabel = title,
		multiline = false,
		toolbarActions,
		onSelect,
		onMoveStart,
		onResizeStart,
		onBringForward,
		onSendBackward,
		onDelete,
		onMeasure,
		onInput,
		onBlur
	}: Props = $props();

	let contentElement = $state<HTMLDivElement | null>(null);
	/** What the element shows, as it was last sent or received. */
	let lastValue: string | null = null;
	const metrics = $derived(getIntrinsicTextMetrics(scaleHeight));
	const fontSize = $derived(`${metrics.fontSize}px`);
	const padding = $derived(`${metrics.paddingBlock}px ${metrics.paddingInline}px`);
	const textStyle = $derived(
		`font-size:${fontSize};padding:${padding};font-family:${fontFamily};font-weight:${fontWeight};line-height:${lineHeight};letter-spacing:${letterSpacing};color:${color};background:${background};border-radius:${borderRadius};transform:translate(${offsetX}, ${offsetY});`
	);

	function getNormalizedValue(text: string) {
		if (multiline) {
			return text
				.replace(/\r\n/g, '\n')
				.replace(/\u00a0/g, ' ')
				.replace(/\n{3,}/g, '\n\n')
				.trim();
		}

		return text.replace(/\s+/g, ' ').trim();
	}

	/** The cursor stays where it was, since the browser keeps it while a button has focus. */
	export function focusText({ selectAll = false } = {}) {
		if (!contentElement) return;
		// Text below the edge of the screen must not scroll the board.
		contentElement.focus({ preventScroll: true });
		if (selectAll) window.getSelection()?.selectAllChildren(contentElement);
	}

	/** The key that chose a colour may still be held down when the text gets focus. */
	function handleKeyDown(event: KeyboardEvent) {
		if (event.key === 'Enter' && event.repeat) event.preventDefault();
	}

	function syncWidth() {
		if (!contentElement) return;
		const rect = contentElement.getBoundingClientRect();
		onMeasure({
			width: Math.ceil(rect.width),
			height: Math.ceil(rect.height)
		});
	}

	function readValue(element: HTMLDivElement) {
		lastValue = getNormalizedValue(element.innerText || element.textContent || '');
		return lastValue;
	}

	function handleInput(event: Event & { currentTarget: HTMLDivElement }) {
		onInput?.(readValue(event.currentTarget));
	}

	function handleBlur(event: FocusEvent & { currentTarget: HTMLDivElement }) {
		onBlur?.(readValue(event.currentTarget), event.currentTarget);
	}

	// The template must not render the text. Writing to it moves the cursor to the
	// start, so only changes from outside, such as undo, reach the element.
	$effect(() => {
		if (!contentElement || value === lastValue) return;
		lastValue = value;
		contentElement.textContent = value;
		syncWidth();
	});

	onMount(() => {
		if (!contentElement) return;


		const observer = new ResizeObserver(() => syncWidth());
		observer.observe(contentElement);

		return () => observer.disconnect();
	});

</script>

<WidgetShell
	{title}
	{x}
	{y}
	{w}
	{h}
	{z}
	chrome={false}
	fitContentWidth={true}
	allowBodyOverflow={true}
	dragFromEditable={editable}
	{selected}
	{toolbarActions}
	{onSelect}
	{onMoveStart}
	{onResizeStart}
	{onBringForward}
	{onSendBackward}
	{onDelete}
>
	<div
		bind:this={contentElement}
		class="intrinsic-text"
		class:multiline
		contenteditable={editable ? 'true' : undefined}
		role={editable ? 'textbox' : undefined}
		aria-label={ariaLabel}
		spellcheck={editable ? 'false' : undefined}
		style={textStyle}
		onkeydown={handleKeyDown}
		oninput={handleInput}
		onblur={handleBlur}
	></div>
</WidgetShell>

<style>
	.intrinsic-text {
		display: inline-grid;
		place-items: center;
		min-height: 100%;
		width: max-content;
		box-sizing: border-box;
		text-align: center;
		white-space: nowrap;
		outline: none;
	}

	.intrinsic-text.multiline {
		width: fit-content;
		max-width: 100%;
		white-space: pre-wrap;
	}
</style>
