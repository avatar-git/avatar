/**
 * Type declarations for optional export dependencies.
 * These packages are dynamically imported only when their features are used.
 * If not installed, the dynamic import will fail gracefully at runtime.
 */

declare module 'gif.js' {
  class GIF {
    constructor(options?: Record<string, unknown>);
    addFrame(element: HTMLCanvasElement | ImageData, options?: Record<string, unknown>): void;
    on(event: string, callback: (...args: unknown[]) => void): void;
    render(): void;
  }
  export default GIF;
}

declare module 'jspdf' {
  export class jsPDF {
    constructor(options?: Record<string, unknown>);
    addImage(data: string | HTMLCanvasElement, format: string, x: number, y: number, w: number, h: number): void;
    text(text: string, x: number, y: number, options?: Record<string, unknown>): void;
    save(filename: string): void;
    setFontSize(size: number): void;
    setTextColor(r: number, g: number, b: number): void;
    addPage(): void;
    output(type: string): string | ArrayBuffer;
  }
}

declare module 'qr-code-styling' {
  export default class QRCodeStyling {
    constructor(options?: Record<string, unknown>);
    append(container: HTMLElement): void;
    getRawData(type?: string): Promise<Blob | null>;
    update(options?: Record<string, unknown>): void;
  }
}

declare module 'jszip' {
  class JSZip {
    file(name: string, data: string | ArrayBuffer | Uint8Array | Blob, options?: Record<string, unknown>): this;
    folder(name: string): JSZip;
    generateAsync(options: Record<string, unknown>): Promise<Blob>;
  }
  export default JSZip;
}
