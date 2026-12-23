// The text editor and the QR encoder make up most of the JavaScript and are not
// on every board, so they are fetched when first needed.
export const loadBodyTextWidget = () => import("./BodyTextWidget.svelte");
export const loadQrCodeWidget = () => import("./QrCodeWidget.svelte");

/** Fetches them ahead of time. A failure shows in the widget instead. */
export function preloadWidgets() {
  void Promise.allSettled([loadBodyTextWidget(), loadQrCodeWidget()]);
}
