// Transport seam: PeerJS in the app (peer.ts), an in-memory fake in tests.

export interface Conn {
  send(data: string): void;
  onData(fn: (data: string) => void): void;
  onClose(fn: () => void): void;
  close(): void;
}

export interface Transport {
  /** Open a room under this code. Rejects with 'taken' if the code is in use. */
  host(code: string, onConn: (c: Conn) => void): Promise<void>;
  /** Connect to a room. Rejects with 'no-room' if nobody hosts that code. */
  join(code: string): Promise<Conn>;
  /** Leave: closes every connection. */
  destroy(): void;
}

/** In-memory network. Every payload a device receives is logged under its label. */
export class FakeNetwork {
  readonly received = new Map<string, string[]>();
  private rooms = new Map<string, (c: Conn) => void>();

  device(label: string): Transport {
    const net = this;
    const conns = new Set<Conn>();
    let hosted: string | null = null;
    const log = (d: string) => {
      const list = net.received.get(label) ?? [];
      list.push(d);
      net.received.set(label, list);
    };
    return {
      async host(code, onConn) {
        if (net.rooms.has(code)) throw new Error('taken');
        hosted = code;
        net.rooms.set(code, (c) => {
          conns.add(c);
          onConn(c);
        });
      },
      async join(code) {
        const accept = net.rooms.get(code);
        if (!accept) throw new Error('no-room');
        const [mine, theirs] = pipe(log);
        conns.add(mine);
        accept(theirs);
        return mine;
      },
      destroy() {
        if (hosted) net.rooms.delete(hosted);
        conns.forEach((c) => c.close());
        conns.clear();
      },
    };
  }
}

/** Two linked Conns. `logA` records what side A receives. Delivery is synchronous. */
function pipe(logA: (d: string) => void): [Conn, Conn] {
  type Side = { data: ((d: string) => void)[]; close: (() => void)[]; open: boolean };
  const a: Side = { data: [], close: [], open: true };
  const b: Side = { data: [], close: [], open: true };
  const shut = () => {
    if (!a.open) return;
    a.open = b.open = false;
    [...a.close, ...b.close].forEach((fn) => fn());
  };
  const make = (me: Side, them: Side, log?: (d: string) => void): Conn => ({
    send(d) {
      if (!me.open) return;
      if (log) log(d);
      them.data.forEach((fn) => fn(d));
    },
    onData: (fn) => void me.data.push(fn),
    onClose: (fn) => void me.close.push(fn),
    close: shut,
  });
  // A's incoming data is what B sends, so B's sender logs into A's log.
  return [make(a, b), make(b, a, logA)];
}
