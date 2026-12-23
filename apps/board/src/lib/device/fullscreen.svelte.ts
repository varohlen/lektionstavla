const DOCK_TRIGGER_ZONE_PX = 80;
const DOCK_HIDE_DELAY_MS = 2400;
const HINT_DURATION_MS = 2600;

/** Fullscreen mode, where the dock hides until the pointer nears the bottom. */
export class Fullscreen {
  active = $state(false);
  hintVisible = $state(false);
  dockVisible = $state(false);
  #dockTimeout: number | undefined;
  #hintTimeout: number | undefined;
  #isDockBusy: () => boolean;

  /** `isDockBusy` is true while a menu is open, which keeps the dock in place. */
  constructor(isDockBusy: () => boolean) {
    this.#isDockBusy = isDockBusy;
  }

  async toggle() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch (error) {
      console.error("Fullscreen failed", error);
    }
  }

  handleChange() {
    this.active = Boolean(document.fullscreenElement);
    this.dockVisible = false;
    this.hintVisible = this.active;
    this.destroy();

    if (this.active) {
      this.#hintTimeout = window.setTimeout(() => (this.hintVisible = false), HINT_DURATION_MS);
    }
  }

  handlePointerMove(event: PointerEvent) {
    if (!this.active || event.clientY <= window.innerHeight - DOCK_TRIGGER_ZONE_PX) return;

    this.dockVisible = true;
    this.hideDockLater();
  }

  keepDock() {
    window.clearTimeout(this.#dockTimeout);
  }

  hideDockLater() {
    this.keepDock();
    if (!this.active) return;

    this.#dockTimeout = window.setTimeout(() => {
      if (!this.#isDockBusy()) this.dockVisible = false;
    }, DOCK_HIDE_DELAY_MS);
  }

  destroy() {
    window.clearTimeout(this.#dockTimeout);
    window.clearTimeout(this.#hintTimeout);
  }
}
