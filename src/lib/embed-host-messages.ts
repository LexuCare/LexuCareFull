/** postMessage types between embed iframe and host page (embed.js). */

export const LEXUCARE_HOST_CLOSE = "lexucare:close" as const;
export const LEXUCARE_HOST_RESIZE = "lexucare:resize" as const;

export type LexuCareHostMessage =
  | { type: typeof LEXUCARE_HOST_CLOSE }
  | { type: typeof LEXUCARE_HOST_RESIZE; expanded: boolean };

export function postToEmbedHost(message: LexuCareHostMessage): void {
  if (typeof window === "undefined" || window.parent === window) return;
  window.parent.postMessage(message, "*");
}
