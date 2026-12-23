<script lang="ts">
    import { fly } from "svelte/transition";

    type Props = {
        open: boolean;
        showGrid: boolean;
        snapToGrid: boolean;
        soundEnabled: boolean;
        /** 0–1 */
        soundVolume: number;
        onToggleSound: () => void;
        onSoundVolumeChange: (volume: number) => void;
        onTestSound: () => void;
        onResetBoard: () => void;
        onToggleShowGrid: () => void;
        onToggleSnapToGrid: () => void;
    };

    let {
        open,
        showGrid,
        snapToGrid,
        soundEnabled,
        soundVolume,
        onToggleSound,
        onSoundVolumeChange,
        onTestSound,
        onResetBoard,
        onToggleShowGrid,
        onToggleSnapToGrid,
    }: Props = $props();
</script>

{#if open}
    <div class="panel" transition:fly={{ y: 8, duration: 150 }}>
        <p class="panel-title">Inställningar</p>

        <div class="section">
            <p class="section-label">Precision</p>
            <div class="toggle-row-group">
                <button class="toggle-row" type="button" onclick={onToggleShowGrid}>
                    <span class="toggle-label">Visa rutnät</span>
                    <span class="toggle-pill" class:active={showGrid}>
                        <span class="toggle-thumb"></span>
                    </span>
                </button>

                <button class="toggle-row" type="button" onclick={onToggleSnapToGrid}>
                    <span class="toggle-label">Snap till rutnät</span>
                    <span class="toggle-pill" class:active={snapToGrid}>
                        <span class="toggle-thumb"></span>
                    </span>
                </button>
            </div>
        </div>

        <div class="section">
            <p class="section-label">Ljud</p>
            <div class="toggle-row-group">
                <button
                    class="toggle-row"
                    type="button"
                    role="switch"
                    aria-checked={soundEnabled}
                    onclick={onToggleSound}
                >
                    <span class="toggle-label">Ljud när en timer är slut</span>
                    <span class="toggle-pill" class:active={soundEnabled}>
                        <span class="toggle-thumb"></span>
                    </span>
                </button>

                {#if soundEnabled}
                    <div class="volume-row">
                        <label class="volume-label">
                            <span class="toggle-label">Volym</span>
                            <input
                                class="volume-slider"
                                type="range"
                                min="0.1"
                                max="1"
                                step="0.1"
                                value={soundVolume}
                                oninput={(event) =>
                                    onSoundVolumeChange(
                                        event.currentTarget.valueAsNumber,
                                    )}
                            />
                        </label>
                        <button class="volume-test" type="button" onclick={onTestSound}>
                            Prova
                        </button>
                    </div>
                {/if}
            </div>
        </div>

        <div class="section section--danger">
            <button class="reset-btn" type="button" onclick={onResetBoard}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                </svg>
                <span>Rensa tavla</span>
            </button>
        </div>

        <div class="section section--footer">
            <p class="stats-note">
                Vi räknar hur många gånger tavlan öppnas. Bara antalet sparas, och inget om dig:
                ingen IP-adress, inget id och inga kakor.
            </p>
            <a class="site-link" href="https://lektionstavla.se" target="_blank" rel="noopener">
                lektionstavla.se
                <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                    <polyline points="15 3 21 3 21 9" />
                    <line x1="10" y1="14" x2="21" y2="3" />
                </svg>
            </a>
        </div>
    </div>
{/if}

<style>
    .panel {
        position: fixed;
        bottom: 4.2rem;
        left: 50%;
        transform: translateX(-50%);
        z-index: 19;
        width: min(26rem, calc(100vw - 2rem));
        max-height: calc(100vh - 6rem);
        overflow-y: auto;
        padding: 1rem 1.1rem;
        border: 1px solid var(--border);
        border-radius: 0.85rem;
        background: var(--surface);
        box-shadow: var(--shadow);
    }

    .panel-title {
        margin: 0 0 0.85rem;
        font-size: 0.78rem;
        font-weight: 700;
        color: var(--muted);
        text-transform: uppercase;
        letter-spacing: 0.06em;
    }

    .section {
        padding: 0.75rem 0;
        border-top: 1px solid var(--border);
    }

    .section:first-of-type {
        border-top: none;
        padding-top: 0;
    }

    .section--danger {
        padding-bottom: 0;
    }

    .section-label {
        margin: 0 0 0.5rem;
        font-size: 0.7rem;
        font-weight: 700;
        color: var(--muted);
        text-transform: uppercase;
        letter-spacing: 0.05em;
        display: flex;
        align-items: center;
        gap: 0.4rem;
    }

    .toggle-row-group {
        display: grid;
        gap: 0.4rem;
    }

    .toggle-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        width: 100%;
        padding: 0.55rem 0.7rem;
        border: 1px solid var(--border);
        border-radius: 0.5rem;
        background: var(--surface-soft);
        color: var(--text);
        font: inherit;
        font-size: 0.88rem;
        font-weight: 600;
        cursor: pointer;
        transition: background 120ms ease;
    }

    .toggle-row:hover {
        background: color-mix(in srgb, var(--brand-primary-500) 6%, var(--surface-soft));
    }

    .toggle-label {
        line-height: 1;
    }

    .toggle-pill {
        --pill-width: 2.4rem;
        --pill-height: 1.4rem;
        --pill-padding: 0.15rem;
        --thumb-size: 1rem;

        position: relative;
        display: inline-flex;
        align-items: center;
        width: var(--pill-width);
        height: var(--pill-height);
        padding: var(--pill-padding);
        border-radius: 999px;
        background: color-mix(in srgb, var(--text) 12%, transparent);
        transition: background 140ms ease;
    }

    .toggle-pill.active {
        background: color-mix(in srgb, var(--brand-primary-500) 40%, var(--surface-soft));
    }

    .toggle-thumb {
        display: block;
        width: var(--thumb-size);
        height: var(--thumb-size);
        border-radius: 999px;
        background: var(--surface);
        box-shadow: 0 1px 3px color-mix(in srgb, var(--text) 12%, transparent);
        transform: translateX(0);
        transition: transform 140ms ease;
    }

    .toggle-pill.active .toggle-thumb {
        transform: translateX(calc(var(--pill-width) - var(--thumb-size) - var(--pill-padding) * 2));
    }

    .volume-row,
    .volume-label {
        display: flex;
        align-items: center;
        gap: 0.7rem;
    }

    .volume-row {
        padding: 0 0.7rem;
        font-size: 0.88rem;
        font-weight: 600;
    }

    .volume-label,
    .volume-slider {
        flex: 1;
        min-width: 0;
    }

    .volume-slider {
        accent-color: var(--brand-primary-500);
    }

    .volume-test {
        padding: 0.4rem 0.7rem;
        border: 1px solid var(--border);
        border-radius: 0.5rem;
        background: var(--surface-soft);
        color: var(--text);
        font: inherit;
        font-size: 0.82rem;
        cursor: pointer;
    }

    .volume-test:hover {
        background: color-mix(in srgb, var(--brand-primary-500) 6%, var(--surface-soft));
    }

    .reset-btn {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        width: 100%;
        padding: 0.55rem 0.7rem;
        border: 1px solid color-mix(in srgb, #e53e3e 20%, var(--border));
        border-radius: 0.5rem;
        background: color-mix(in srgb, #e53e3e 4%, var(--surface-soft));
        color: var(--text);
        font: inherit;
        font-size: 0.82rem;
        font-weight: 600;
        cursor: pointer;
        transition: background 120ms ease, border-color 120ms ease;
    }

    .reset-btn:hover {
        background: color-mix(in srgb, #e53e3e 10%, var(--surface-soft));
        border-color: color-mix(in srgb, #e53e3e 35%, var(--border));
    }

    .reset-btn svg {
        width: 0.9rem;
        height: 0.9rem;
        fill: none;
        stroke: #e53e3e;
        stroke-linecap: round;
        stroke-linejoin: round;
        stroke-width: 1.8;
        flex-shrink: 0;
    }

    .section--footer {
        padding-bottom: 0;
        text-align: center;
    }

    .stats-note {
        margin: 0 0 0.5rem;
        font-size: 0.68rem;
        line-height: 1.4;
        color: var(--muted);
    }

    .site-link {
        display: inline-flex;
        align-items: center;
        gap: 0.3rem;
        font-size: 0.72rem;
        font-weight: 600;
        color: var(--muted);
        text-decoration: none;
        transition: color 120ms ease;
    }

    .site-link:hover {
        color: var(--text);
    }

    .site-link svg {
        width: 0.7rem;
        height: 0.7rem;
        fill: none;
        stroke: currentColor;
        stroke-linecap: round;
        stroke-linejoin: round;
        stroke-width: 2;
    }
</style>
