// Peer-to-peer link. PeerJS' public broker only introduces the devices; game traffic goes directly between them.
import { Peer } from 'peerjs';
export const PUBLIC_URL = 'https://5panners.github.io/duckhunt/';
const PRE = 'xmas-duckhunt-v1-';
const AB = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const makeCode = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (n) => AB[n % AB.length]).join('');

export function hostRoom({ onOpen, onMsg, onJoin, onLeave, onError }) {
  let code = sessionStorage.dhroom || makeCode(), peer, tries = 0;
  const links = new Map(); // peer id -> reliable connection
  const start = () => {
    peer = new Peer(PRE + code);
    peer.on('open', () => { tries = 0; sessionStorage.dhroom = code; onOpen(code); });
    peer.on('connection', (c) => {
      const id = c.peer;
      c.on('open', () => { if (c.label === 'ctl') { links.set(id, c); onJoin(id, c.metadata || {}); } });
      c.on('data', (d) => { if (d && typeof d === 'object') onMsg(id, d); });
      c.on('close', () => { if (c.label === 'ctl' && links.get(id) === c) { links.delete(id); onLeave(id); } });
    });
    peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => { try { peer.reconnect(); } catch {} }, 1500); });
    peer.on('error', (e) => {
      if (e.type === 'unavailable-id') { peer.destroy(); code = makeCode(); start(); }
      else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) {
        onError('No internet connection. Trying again…');
        if (!peer.open && !peer.disconnected) { peer.destroy(); setTimeout(start, Math.min(15000, 2000 * ++tries)); }
      }
    });
  };
  start();
  return { send(id, m) { const c = links.get(id); if (c?.open) c.send(m); }, all(m) { for (const c of links.values()) if (c.open) c.send(m); }, drop(id) { links.get(id)?.close(); } };
}

export function joinRoom(code, metadata, { onOpen, onMsg, onLost, onError }) {
  const peer = new Peer(); let ctl, aim, dead = false, opened = false;
  const lost = () => { if (dead) return; dead = true; clearTimeout(t); peer.destroy(); opened ? onLost() : onError('Could not reach the big screen. Check both are on the same Wi-Fi, then try again.'); };
  const t = setTimeout(() => { if (!opened) lost(); }, 15000);
  peer.on('open', () => {
    ctl = peer.connect(PRE + code, { label: 'ctl', reliable: true, serialization: 'json', metadata });
    ctl.on('open', () => { opened = true; clearTimeout(t); onOpen(); aim = peer.connect(PRE + code, { label: 'aim', reliable: false, serialization: 'json' }); });
    ctl.on('data', onMsg); ctl.on('close', lost); ctl.on('error', lost);
  });
  peer.on('error', (e) => {
    if (dead) return;
    if (e.type === 'peer-unavailable') { dead = true; clearTimeout(t); peer.destroy(); onError(`No game found with code ${code}. Check the code on the big screen.`); }
    else if (!opened) lost();
  });
  return {
    send(m) { if (ctl?.open) ctl.send(m); },
    aim(m) { const c = aim?.open ? aim : ctl; if (c?.open && (c.dataChannel?.bufferedAmount ?? 0) < 2000) c.send(m); },
    close() { dead = true; peer.destroy(); },
  };
}
