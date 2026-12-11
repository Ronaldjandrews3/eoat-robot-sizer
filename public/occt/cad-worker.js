/* global importScripts, occtimportjs */
importScripts('./occt-import-js.js');

let occtPromise = null;

function getOcct() {
  if (!occtPromise) {
    occtPromise = occtimportjs({
      locateFile: function (path) {
        return './' + path;
      },
    });
  }
  return occtPromise;
}

self.onmessage = async function (ev) {
  const { id, format, buffer, params } = ev.data;
  try {
    const occt = await getOcct();
    const bytes = new Uint8Array(buffer);
    const triangulationParams = params || {
      linearUnit: 'millimeter',
      linearDeflectionType: 'bounding_box_ratio',
      linearDeflection: 0.004,
      angularDeflection: 0.35,
    };

    let result;
    if (format === 'step') {
      result = occt.ReadStepFile(bytes, triangulationParams);
    } else if (format === 'iges') {
      result = occt.ReadIgesFile(bytes, triangulationParams);
    } else if (format === 'brep') {
      result = occt.ReadBrepFile(bytes, triangulationParams);
    } else {
      throw new Error('Unsupported OCCT format: ' + format);
    }

    if (!result || !result.success) {
      self.postMessage({
        id,
        ok: false,
        error: 'OpenCASCADE could not parse any solid/surface geometry from this CAD file.',
      });
      return;
    }

    self.postMessage({ id, ok: true, result });
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  }
};
