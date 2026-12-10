// PeerJS adapter. Uses the free public PeerJS signalling server; data goes peer to peer.
// Not imported by tests: they use FakeNetwork.
import { Peer, type DataConnection } from 'peerjs';
import type { Conn, Transport } from './transport';

const PREFIX = 'auction-night-room-';
const JOIN_TIMEOUT_MS = 15_000;

function wrap(dc: DataConnection): Conn {
  return {
    send: (d) => {
      if (dc.open) void dc.send(d);
    },
    onData: (fn) => void dc.on('data', (d) => typeof d === 'string' && fn(d)),
    onClose: (fn) => {
      dc.on('close', fn);
      dc.on('error', fn);
    },
    close: () => dc.close(),
  };
}

export function createPeerTransport(): Transport {
  let peer: Peer | null = null;
  return {
    host(code, onConn) {
      return new Promise((resolve, reject) => {
        const p = new Peer(PREFIX + code);
        peer = p;
        p.on('open', () => resolve());
        p.on('error', (e) => {
          if (e.type === 'unavailable-id') {
            p.destroy();
            reject(new Error('taken'));
          } else reject(e);
        });
        p.on('connection', (dc) => dc.on('open', () => onConn(wrap(dc))));
        // Keep the room reachable if the signalling socket drops.
        p.on('disconnected', () => {
          if (!p.destroyed) p.reconnect();
        });
      });
    },
    join(code) {
      return new Promise((resolve, reject) => {
        const p = new Peer();
        peer = p;
        const timer = setTimeout(() => reject(new Error('no-room')), JOIN_TIMEOUT_MS);
        p.on('error', () => {
          clearTimeout(timer);
          reject(new Error('no-room'));
        });
        p.on('open', () => {
          const dc = p.connect(PREFIX + code, { reliable: true, serialization: 'raw' });
          dc.on('open', () => {
            clearTimeout(timer);
            resolve(wrap(dc));
          });
        });
      });
    },
    destroy() {
      peer?.destroy();
      peer = null;
    },
  };
}
