export const PPTX_LIMITS = { mb: 25, pages: 50 };

export class PowerPointImportError extends Error {
  readonly reason: 'format' | 'size' | 'pages' | 'renderPage' | 'uploadPage' | 'readTimeout' | 'anchorMissing';

  readonly page?: number;

  constructor(reason: PowerPointImportError['reason'], page?: number) {
    super(reason);
    this.reason = reason;
    this.page = page;
  }
}

export interface PowerPointFrame extends Window {
  renderLessonPowerPoint?: (file: File, signal: AbortSignal, progress: (done: number, total: number) => void) => Promise<File[]>;
}
