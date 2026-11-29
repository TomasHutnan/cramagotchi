/** Embeddings are stored as little-endian Float32Array blobs (4 bytes per dimension). */
export function vectorToBlob(v: number[]): Buffer {
  return Buffer.from(new Float32Array(v).buffer);
}

export function blobToVector(blob: Buffer): number[] {
  // Copy into an aligned buffer: a Buffer's byteOffset is not always a multiple of 4.
  const copy = new Uint8Array(blob.byteLength);
  copy.set(blob);
  return Array.from(new Float32Array(copy.buffer));
}
