// Hosts grant named, zero-argument capabilities. Models cannot supply a URL,
// payload, label, script or destination. Results stay outside the guest VM.
export type Action = { label: string; run: (signal: AbortSignal) => Promise<void> | void };
export type Resource = (signal: AbortSignal) => Promise<string>;
export type Grants = {
  actions?: ReadonlyMap<string, Action>;
  resources?: ReadonlyMap<string, Resource>;
};

export function describeGrants(grants: Grants) {
  const lines: string[] = [];
  for (const kind of ['action','resource'] as const) {
    const keys = Array.from(grants[`${kind}s`]?.keys() ?? []);
    if (!keys.every(name => /^[a-z][a-z0-9_-]{0,39}$/.test(name))) throw Error('Invalid grant');
    if (keys.length) lines.push(`Use <${kind} name="${keys[0]}"/> with only these granted names: ${keys.join(', ')}.`);
  }
  return lines.join('\n');
}

// One pending lookup per host token and answer, aborted on host disposal.
export function resourceCache() {
  const cache = new Map<Resource,Promise<string>>();
  const controller = new AbortController();
  return {
    load(resource: Resource) {
      let request = cache.get(resource);
      if (!request) {
        request = Promise.resolve().then(() => {
          controller.signal.throwIfAborted();
          return resource(controller.signal);
        }).then(value => {
          controller.signal.throwIfAborted();
          if (typeof value !== 'string' || value.length > 4000) throw Error('Invalid resource');
          return value;
        });
        cache.set(resource,request);
      }
      return request;
    },
    dispose() { controller.abort(); cache.clear(); },
  };
}
