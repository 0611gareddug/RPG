// 멀티플레이: 방장 기기가 서버 역할 (PeerJS, WebRTC P2P)
import Peer from 'peerjs';

const PREFIX = 'opcore-rpg-';
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const makeCode = () => Array.from({ length: 6 }, () => ALPHA[(Math.random() * ALPHA.length) | 0]).join('');

const PEER_OPTS = { debug: 0, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }, { urls: 'stun:global.stun.twilio.com:3478' }] } };

export class NetHost {
  constructor(h) { this.h = h; this.conns = new Map(); this.nextId = 2; }
  open() {
    return new Promise((res, rej) => {
      const tryOpen = (n) => {
        this.code = makeCode();
        const peer = new Peer(PREFIX + this.code, PEER_OPTS);
        this.peer = peer;
        peer.on('open', () => res(this.code));
        peer.on('error', (e) => { if (e.type === 'unavailable-id' && n < 4) { peer.destroy(); tryOpen(n + 1); } else if (!this.code || !this.opened) rej(e); else this.h.onError?.(e); });
        peer.on('connection', (c) => this.accept(c));
        peer.on('disconnected', () => { try { peer.reconnect(); } catch (e) {} });
      };
      tryOpen(0);
      setTimeout(() => rej(new Error('timeout')), 15000);
    }).then((c) => { this.opened = true; return c; });
  }
  accept(conn) {
    conn.on('open', () => {
      if (this.conns.size >= 3 || this.h.locked?.()) { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 300); return; }
      const id = this.nextId++;
      conn.pid = id; this.conns.set(id, conn);
      conn.on('data', (m) => this.h.onMsg(id, m));
      conn.on('close', () => { this.conns.delete(id); this.h.onLeave(id); });
      conn.on('error', () => { this.conns.delete(id); this.h.onLeave(id); });
      conn.send({ t: 'welcome', id });
    });
  }
  send(id, m) { const c = this.conns.get(id); if (c && c.open) c.send(m); }
  broadcast(m) { for (const c of this.conns.values()) if (c.open) c.send(m); }
  close() { try { for (const c of this.conns.values()) c.close(); this.peer?.destroy(); } catch (e) {} this.conns.clear(); }
}

export class NetClient {
  constructor(h) { this.h = h; }
  join(code) {
    return new Promise((res, rej) => {
      const peer = new Peer(PEER_OPTS);
      this.peer = peer;
      let done = false;
      const fail = (e) => { if (!done) { done = true; rej(e); } };
      peer.on('error', fail);
      peer.on('open', () => {
        const conn = peer.connect(PREFIX + code.toUpperCase(), { reliable: true, serialization: 'json' });
        this.conn = conn;
        conn.on('open', () => {});
        conn.on('data', (m) => {
          if (m.t === 'welcome' && !done) { done = true; this.id = m.id; res(m.id); }
          else if (m.t === 'full') fail(new Error('full'));
          this.h.onMsg(m);
        });
        conn.on('close', () => { if (done) this.h.onClose(); else fail(new Error('closed')); });
        conn.on('error', fail);
      });
      setTimeout(() => fail(new Error('timeout')), 12000);
    });
  }
  send(m) { if (this.conn && this.conn.open) this.conn.send(m); }
  close() { try { this.conn?.close(); this.peer?.destroy(); } catch (e) {} }
}
