// Bellekte çalışan depolama (Durable Object storage'ın kullandığımız kısmı)
export class MemStore {
  constructor() { this.m = new Map(); }
  async get(k) { const v = this.m.get(k); return v === undefined ? undefined : structuredClone(v); }
  async put(k, v) { this.m.set(k, structuredClone(v)); }
  async delete(k) { return this.m.delete(k); }
  async list({ prefix = '' } = {}) {
    return new Map([...this.m.keys()].filter((k) => k.startsWith(prefix)).sort().map((k) => [k, structuredClone(this.m.get(k))]));
  }
}
