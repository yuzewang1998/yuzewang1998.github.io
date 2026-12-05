// Stable descending depth order. Translating the camera adds a constant to all depths.
export function makeSorter(xyz) {
  const count = xyz.length / 3;
  const depth = new Float32Array(count);
  const bits = new Uint32Array(depth.buffer);
  const intermediate = new Uint32Array(count);
  const low = new Uint32Array(65536);
  const high = new Uint32Array(65536);
  return function sort(forward) {
    low.fill(0); high.fill(0);
    const [x, y, z] = forward;
    for (let i = 0, k = 0; i < count; i++, k += 3) {
      depth[i] = xyz[k] * x + xyz[k+1] * y + xyz[k+2] * z;
      const b = bits[i];
      const key = (b & 0x80000000) ? b : ((~b) ^ 0x80000000);
      bits[i] = key;
      low[key & 65535]++;
      high[key >>> 16]++;
    }
    let a = 0, b = 0;
    for (let j = 0; j < 65536; j++) {
      const l = low[j], h = high[j];
      low[j] = a; high[j] = b;
      a += l; b += h;
    }
    for (let i = 0; i < count; i++) intermediate[low[bits[i] & 65535]++] = i;
    const result = new Uint32Array(count);
    for (let i = 0; i < count; i++) {
      const index = intermediate[i];
      result[high[bits[index] >>> 16]++] = index;
    }
    return result;
  };
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  let sort;
  self.onmessage = ({data}) => {
    if (data.xyz) { sort = makeSorter(data.xyz); return; }
    const result = sort(data.forward);
    self.postMessage({version:data.version, result}, [result.buffer]);
  };
}
