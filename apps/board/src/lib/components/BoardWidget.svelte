<script lang="ts">
	import {
		formatTimer,
		getWidgetRemainingSeconds,
		type Board,
		type ResizeCorner,
		type WidgetInstance
	} from '$lib/board';
	import { config as themeConfig } from '$lib/theme';
	import AnalogClockWidget from './widgets/AnalogClockWidget.svelte';
	import DateWidget from './widgets/DateWidget.svelte';
	import DigitalClockWidget from './widgets/DigitalClockWidget.svelte';
	import GroupsWidget from './widgets/GroupsWidget.svelte';
	import ImageWidget from './widgets/ImageWidget.svelte';
	import { loadBodyTextWidget, loadQrCodeWidget } from './widgets/lazy';
	import LcdClockWidget from './widgets/LcdClockWidget.svelte';
	import LessonTimerWidget from './widgets/LessonTimerWidget.svelte';
	import LogoWidget from './widgets/LogoWidget.svelte';
	import NoiseMeterWidget from './widgets/NoiseMeterWidget.svelte';
	import RandomNameWidget from './widgets/RandomNameWidget.svelte';
	import ScheduleWidget from './widgets/ScheduleWidget.svelte';
	import StopwatchWidget from './widgets/StopwatchWidget.svelte';
	import TextWidget from './widgets/TextWidget.svelte';
	import TimerWidget from './widgets/TimerWidget.svelte';
	import TrafficLightWidget from './widgets/TrafficLightWidget.svelte';
	import TrelsonWidget from './widgets/TrelsonWidget.svelte';
	import WidgetLoadError from './widgets/WidgetLoadError.svelte';

	type Props = {
		board: Board;
		widget: WidgetInstance;
		/** Called in the click that starts a countdown, so its sound may play later. */
		onCountdownStart: () => void;
	};

	let { board, widget, onCountdownStart }: Props = $props();

	const timeFormatter = new Intl.DateTimeFormat('sv-SE', { hour: '2-digit', minute: '2-digit' });
	const dateFormatter = new Intl.DateTimeFormat('sv-SE', {
		weekday: 'long',
		day: 'numeric',
		month: 'long'
	});

	const id = $derived(widget.id);
	const now = $derived(board.now);
	const isDark = $derived(board.theme === 'dark');
	const view = $derived(board.getView(widget));
	const shell = $derived({
		x: view.x,
		y: view.y,
		w: view.w,
		h: view.h,
		z: widget.z,
		selected: board.selectedId === id,
		onSelect: () => (board.selectedId = id),
		onMoveStart: (event: PointerEvent) => board.startDrag(event, id),
		onResizeStart: (event: PointerEvent, corner: ResizeCorner) =>
			board.startDrag(event, id, corner),
		onBringForward: () => board.moveLayer(id, 'forward'),
		onSendBackward: () => board.moveLayer(id, 'backward'),
		onDelete: () => board.remove(id)
	});
	const measured = $derived({
		scaleHeight: view.scaleH,
		onMeasure: (size: { width: number; height: number }) => board.setMeasuredSize(id, size)
	});
	const countdown = $derived({
		onToggle: () => {
			onCountdownStart();
			board.toggleCountdown(id);
		},
		onReset: () => board.resetCountdown(id),
		onAddMinute: () => {
			onCountdownStart();
			board.extendCountdown(id, 60);
		},
		onRunUntil: (time: string) => {
			onCountdownStart();
			return board.runCountdownUntil(id, time);
		}
	});
</script>

{#if widget.type === 'logo'}
	<LogoWidget {...shell} src={isDark ? themeConfig.logos.dark : themeConfig.logos.light} />
{:else if widget.type === 'date'}
	<DateWidget {...shell} {...measured} value={dateFormatter.format(now)} />
{:else if widget.type === 'digital'}
	<DigitalClockWidget {...shell} {...measured} time={timeFormatter.format(now)} />
{:else if widget.type === 'lcd'}
	<LcdClockWidget {...shell} time={timeFormatter.format(now)} seconds={now.getSeconds()} />
{:else if widget.type === 'analog'}
	<AnalogClockWidget
		{...shell}
		hourAngle={((now.getHours() % 12) + now.getMinutes() / 60) * 30}
		minuteAngle={now.getMinutes() * 6 + now.getSeconds() * 0.1}
		secondAngle={now.getSeconds() * 6}
	/>
{:else if widget.type === 'timer'}
	{@const seconds = getWidgetRemainingSeconds(widget, now.getTime())}
	{@const duration = widget.timerDuration ?? 0}
	<TimerWidget
		{...shell}
		{...countdown}
		{seconds}
		label={formatTimer(seconds)}
		progress={duration > 0 ? seconds / duration : 0}
		running={widget.timerRunning ?? false}
		onSetSeconds={(seconds) => board.setCountdown(id, seconds)}
	/>
{:else if widget.type === 'lessonTimer'}
	<LessonTimerWidget
		{...shell}
		{...countdown}
		durationMinutes={widget.lessonTimerDurationMinutes ?? 60}
		remainingSeconds={getWidgetRemainingSeconds(widget, now.getTime())}
		running={widget.lessonTimerRunning ?? false}
		onDurationChange={(minutes) => board.setCountdown(id, minutes * 60)}
	/>
{:else if widget.type === 'stopwatch'}
	<StopwatchWidget
		{...shell}
		startTime={widget.stopwatchStartTime ?? null}
		accumulated={widget.stopwatchAccumulated ?? 0}
		running={widget.stopwatchRunning ?? false}
		laps={widget.stopwatchLaps ?? []}
		onToggle={() => board.toggleStopwatch(id)}
		onReset={() => board.resetStopwatch(id)}
		onLap={() => board.lapStopwatch(id)}
	/>
{:else if widget.type === 'text'}
	<TextWidget
		{...shell}
		{...measured}
		{isDark}
		value={widget.textValue ?? ''}
		font={widget.textFont ?? themeConfig.textWidget.defaultFont}
		background={widget.textBackground ?? themeConfig.textWidget.defaultBackground}
		color={widget.textColor ?? themeConfig.textWidget.defaultColor}
		fontLabels={themeConfig.textWidget.fontLabels}
		backgroundLabels={themeConfig.textWidget.backgroundLabels}
		colorLabels={themeConfig.textWidget.colorLabels}
		onToggleFont={() => board.toggleTextFont(id)}
		onBackgroundSelect={(background) => board.setTextBackground(id, background)}
		onColorSelect={(color) => board.setTextColor(id, color)}
		onValueChange={(value) => board.setText(id, value)}
	/>
{:else if widget.type === 'bodyText'}
	{#await loadBodyTextWidget() then { default: BodyTextWidget }}
		<BodyTextWidget
			{...shell}
			{isDark}
			resizing={board.isResizing(id)}
			textScale={view.textScale}
			value={widget.textValue ?? ''}
			font={widget.bodyTextFont ?? themeConfig.bodyText.defaultFont}
			background={widget.textBackground ?? themeConfig.textWidget.defaultBackground}
			color={widget.textColor ?? themeConfig.textWidget.defaultColor}
			fontLabels={themeConfig.bodyText.fontLabels}
			fontFamilies={themeConfig.bodyText.fontFamilies}
			backgroundLabels={themeConfig.textWidget.backgroundLabels}
			colorLabels={themeConfig.textWidget.colorLabels}
			onValueChange={(value) => board.setText(id, value)}
			onBackgroundSelect={(background) => board.setTextBackground(id, background)}
			onColorSelect={(color) => board.setTextColor(id, color)}
		/>
	{:catch}
		<WidgetLoadError {...shell} title="Brödtext" />
	{/await}
{:else if widget.type === 'schedule'}
	<ScheduleWidget
		{...shell}
		{now}
		rows={widget.scheduleRows ?? []}
		onChange={(rows) => board.setScheduleRows(id, rows)}
		onDone={() => board.sortSchedule(id)}
	/>
{:else if widget.type === 'randomName'}
	<RandomNameWidget
		{...shell}
		nameList={widget.nameList ?? ''}
		current={widget.pickerCurrent}
		remaining={widget.pickerRemaining}
		onNameListChange={(value) => board.setNameList(id, value)}
		onDraw={() => board.drawName(id)}
		onRestart={() => board.restartNames(id)}
	/>
{:else if widget.type === 'groups'}
	<GroupsWidget
		{...shell}
		nameList={widget.nameList ?? ''}
		mode={widget.groupMode ?? 'count'}
		number={widget.groupNumber ?? 4}
		groups={widget.groupResult ?? []}
		onNameListChange={(value) => board.setNameList(id, value)}
		onGroupingChange={(mode, number) => board.setGrouping(id, mode, number)}
		onMakeGroups={() => board.makeGroups(id)}
	/>
{:else if widget.type === 'trafficLight' && widget.trafficLight && widget.trafficLabels}
	<TrafficLightWidget
		{...shell}
		value={widget.trafficLight}
		labels={widget.trafficLabels}
		onChange={(color) => board.setTrafficLight(id, color)}
		onLabelChange={(color, label) => board.setTrafficLabel(id, color, label)}
	/>
{:else if widget.type === 'noiseMeter'}
	<NoiseMeterWidget
		{...shell}
		limit={widget.noiseLimit ?? 60}
		onLimitChange={(limit) => board.setNoiseLimit(id, limit)}
	/>
{:else if widget.type === 'image'}
	<ImageWidget
		{...shell}
		src={widget.imageSrc}
		onImage={({ src, proportions }) => board.setImage(id, src, proportions)}
	/>
{:else if widget.type === 'qrcode'}
	{#await loadQrCodeWidget() then { default: QrCodeWidget }}
		<QrCodeWidget
			{...shell}
			value={widget.qrValue ?? ''}
			onValueChange={(value) => board.setQrValue(id, value)}
		/>
	{:catch}
		<WidgetLoadError {...shell} title="QR-kod" />
	{/await}
{:else if widget.type === 'trelson' && widget.trelsonPins}
	<TrelsonWidget
		{...shell}
		pins={widget.trelsonPins}
		onPinChange={(field, value) => board.setTrelsonPin(id, field, value)}
	/>
{/if}
