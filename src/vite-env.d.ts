/// <reference types="vite/client" />

declare module 'jsqr' {
  export default function jsQR(data: Uint8ClampedArray, width: number, height: number): { data: string } | null;
}
