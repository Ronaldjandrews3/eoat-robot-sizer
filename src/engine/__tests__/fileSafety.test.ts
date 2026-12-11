import { describe, expect, it } from 'vitest';
import {
  MAX_CAD_FILE_BYTES,
  assertCadFileSize,
  assertGltfIsSelfContained,
  blockExternalUrl,
} from '../fileSafety';

function gltf(doc: unknown): ArrayBuffer {
  return new TextEncoder().encode(JSON.stringify(doc)).buffer as ArrayBuffer;
}

function glb(doc: unknown): ArrayBuffer {
  let json = new TextEncoder().encode(JSON.stringify(doc));
  const padded = new Uint8Array(Math.ceil(json.length / 4) * 4).fill(0x20);
  padded.set(json);
  json = padded;
  const out = new ArrayBuffer(20 + json.length);
  const view = new DataView(out);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, out.byteLength, true);
  view.setUint32(12, json.length, true);
  view.setUint32(16, 0x4e4f534a, true);
  new Uint8Array(out, 20).set(json);
  return out;
}

describe('assertGltfIsSelfContained', () => {
  it('accepts embedded data and GLB binary buffers', () => {
    expect(() =>
      assertGltfIsSelfContained(
        gltf({ buffers: [{ uri: 'data:application/octet-stream;base64,AAAA' }], images: [{ uri: 'data:image/png;base64,AA' }] }),
        'gltf'
      )
    ).not.toThrow();
    expect(() => assertGltfIsSelfContained(glb({ buffers: [{ byteLength: 4 }] }), 'glb')).not.toThrow();
  });

  it('refuses external buffer and image links', () => {
    expect(() =>
      assertGltfIsSelfContained(gltf({ buffers: [{ uri: 'https://example.com/mesh.bin' }] }), 'gltf')
    ).toThrow(/external files/);
    expect(() => assertGltfIsSelfContained(gltf({ buffers: [{ uri: 'mesh.bin' }] }), 'gltf')).toThrow(
      /external files/
    );
    expect(() =>
      assertGltfIsSelfContained(glb({ images: [{ uri: 'http://10.0.0.1/tex.png' }] }), 'glb')
    ).toThrow(/external files/);
  });

  it('refuses malformed files', () => {
    expect(() => assertGltfIsSelfContained(new TextEncoder().encode('{').buffer as ArrayBuffer, 'gltf')).toThrow();
    expect(() => assertGltfIsSelfContained(new ArrayBuffer(8), 'glb')).toThrow(/GLB file/);
  });
});

describe('file limits', () => {
  it('rejects files over the size cap', () => {
    expect(() => assertCadFileSize(MAX_CAD_FILE_BYTES, 'ok.step')).not.toThrow();
    expect(() => assertCadFileSize(MAX_CAD_FILE_BYTES + 1, 'huge.step')).toThrow(/limit/);
  });

  it('only lets data and blob URLs through the loader', () => {
    expect(blockExternalUrl('data:image/png;base64,AA')).toBe('data:image/png;base64,AA');
    expect(blockExternalUrl('blob:http://localhost/abc')).toBe('blob:http://localhost/abc');
    expect(blockExternalUrl('https://example.com/x.bin')).toBe('data:application/octet-stream;base64,');
  });
});
