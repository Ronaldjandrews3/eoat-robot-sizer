/**
 * Checks on CAD files before they are parsed in the browser.
 */

/** Largest CAD file accepted, in bytes. Big enough for real tooling assemblies. */
export const MAX_CAD_FILE_BYTES = 200 * 1024 * 1024;

export function assertCadFileSize(sizeBytes: number, fileName: string): void {
  if (sizeBytes > MAX_CAD_FILE_BYTES) {
    const mb = Math.round(MAX_CAD_FILE_BYTES / (1024 * 1024));
    throw new Error(
      `"${fileName}" is larger than the ${mb} MB limit. Simplify or split the model and try again.`
    );
  }
}

const GLB_MAGIC = 0x46546c67; // "glTF"
const GLB_JSON_CHUNK = 0x4e4f534a; // "JSON"

function readGltfJson(buffer: ArrayBuffer, format: 'gltf' | 'glb'): unknown {
  if (format === 'gltf') {
    return JSON.parse(new TextDecoder().decode(buffer));
  }
  if (buffer.byteLength < 20) {
    throw new Error('GLB file is truncated.');
  }
  const view = new DataView(buffer);
  if (view.getUint32(0, true) !== GLB_MAGIC) {
    throw new Error('GLB file has an invalid header.');
  }
  const chunkLength = view.getUint32(12, true);
  const chunkType = view.getUint32(16, true);
  if (chunkType !== GLB_JSON_CHUNK || 20 + chunkLength > buffer.byteLength) {
    throw new Error('GLB file has an invalid JSON chunk.');
  }
  return JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, chunkLength)));
}

function isEmbeddedUri(uri: unknown): boolean {
  return uri === undefined || (typeof uri === 'string' && uri.trim().toLowerCase().startsWith('data:'));
}

/**
 * glTF files may reference buffers and textures by URL. A model is opened
 * from a local file, so any reference that is not embedded would make the
 * browser fetch an address chosen by whoever made the file. Refuse those.
 */
export function assertGltfIsSelfContained(buffer: ArrayBuffer, format: 'gltf' | 'glb'): void {
  let json: unknown;
  try {
    json = readGltfJson(buffer, format);
  } catch (err) {
    if (err instanceof Error && /GLB file/.test(err.message)) throw err;
    throw new Error('glTF file is not valid JSON.');
  }
  if (!json || typeof json !== 'object') {
    throw new Error('glTF file is not valid.');
  }
  const doc = json as { buffers?: Array<{ uri?: unknown }>; images?: Array<{ uri?: unknown }> };
  const refs = [...(Array.isArray(doc.buffers) ? doc.buffers : []), ...(Array.isArray(doc.images) ? doc.images : [])];
  for (const ref of refs) {
    if (!ref || typeof ref !== 'object' || !isEmbeddedUri(ref.uri)) {
      throw new Error(
        'This glTF file links to external files. Export it as a single .glb (or a .gltf with embedded data) and try again.'
      );
    }
  }
}

/** URL filter for three.js loaders: only embedded data and in-memory blobs. */
export function blockExternalUrl(url: string): string {
  const lower = url.trim().toLowerCase();
  if (lower.startsWith('data:') || lower.startsWith('blob:')) return url;
  return 'data:application/octet-stream;base64,';
}
