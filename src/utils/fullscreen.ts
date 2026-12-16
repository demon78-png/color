export interface FullscreenDocumentLike {
  fullscreenEnabled?: boolean;
  fullscreenElement?: Element | null;
  documentElement?: {
    requestFullscreen?: () => Promise<void> | void;
  };
  exitFullscreen?: () => Promise<void> | void;
}

export function isFullscreenSupported(
  doc: FullscreenDocumentLike | undefined = typeof document !== 'undefined'
    ? (document as FullscreenDocumentLike)
    : undefined,
): boolean {
  if (!doc) return false;
  return Boolean(
    doc.fullscreenEnabled &&
      typeof doc.documentElement?.requestFullscreen === 'function',
  );
}

export function isCurrentlyFullscreen(
  doc: FullscreenDocumentLike | undefined = typeof document !== 'undefined'
    ? (document as FullscreenDocumentLike)
    : undefined,
): boolean {
  return Boolean(doc?.fullscreenElement);
}

export async function toggleDocumentFullscreen(
  doc: FullscreenDocumentLike | undefined = typeof document !== 'undefined'
    ? (document as FullscreenDocumentLike)
    : undefined,
): Promise<boolean> {
  if (!doc) return false;
  try {
    if (doc.fullscreenElement) {
      if (typeof doc.exitFullscreen === 'function') {
        await doc.exitFullscreen();
      }
      return false;
    }
    if (isFullscreenSupported(doc) && doc.documentElement?.requestFullscreen) {
      await doc.documentElement.requestFullscreen();
      return Boolean(doc.fullscreenElement ?? true);
    }
  } catch {
    // Ignore permission or gesture errors safely
  }
  return Boolean(doc.fullscreenElement);
}
