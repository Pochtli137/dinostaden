// One WebRTC connection between two devices, as a Link (docs/multiplayer.md): two data channels,
// 'r' (in order, resent until it is there: what must not be lost) and 'u' (no resend, no order: the
// positions, where a late one is worth nothing). The whole offer and the whole answer go through
// the room in one piece each (no trickle): the ICE candidates are gathered first, at most GATHER_MS.
//   const g = await guestOffer(config);  g.sdp -> the room;  g.accept(answerSdp);  await g.link
//   const h = await hostAnswer(offerSdp, config);  h.sdp -> the room;  await h.link
//   link.send(msg, reliable)   link.onmessage = (msg) => {}   link.onclose = () => {}   link.close()
//   (set onmessage before awaiting link.ready: the other side may speak the moment the channels open)
// Messages are JSON. Free public STUN servers and no TURN relay: two devices behind strict
// (symmetric) NATs do not reach each other, and are told so after CONNECT_MS.
export const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
// (CONNECT_MS is a backstop: a path that cannot be found is told by ICE itself, as "failed", well before it;
// 20 s was too short for a device so busy drawing that it took the answer 17 s late)
const GATHER_MS = 2500, CONNECT_MS = 45000;

function gathered(pc) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((res) => {
    const done = () => { pc.removeEventListener('icegatheringstatechange', check); res(); };
    const check = () => { if (pc.iceGatheringState === 'complete') done(); };
    pc.addEventListener('icegatheringstatechange', check);
    setTimeout(done, GATHER_MS);
  });
}

class Link {
  constructor(pc) {
    this.pc = pc; this.r = null; this.u = null; this.open = false; this.closed = false;
    this.onmessage = null; this.onclose = null;
    this.sent = 0; this.got = 0;
    this.ready = new Promise((res, rej) => { this._res = res; this._rej = rej; });
    this.ready.catch(() => {});
    this._timer = 0;
    pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this._fail(pc.connectionState); });
  }
  _take(ch) {
    if (ch.label === 'r') this.r = ch; else this.u = ch;
    ch.onmessage = (e) => { this.got++; if (this.onmessage) { let m = null; try { m = JSON.parse(e.data); } catch { return; } this.onmessage(m); } };
    ch.onclose = () => this._fail('closed');
    const up = () => { if (!this.open && this.r && this.u && this.r.readyState === 'open' && this.u.readyState === 'open') { this.open = true; clearTimeout(this._timer); this._res(this); } };
    ch.onopen = up; up();
  }
  // the clock for the connection itself starts when both descriptions are set (the room's part,
  // a host that asks every other second, is not counted against it)
  arm() { if (!this.open && !this.closed && !this._timer) this._timer = setTimeout(() => { if (!this.open) this._fail('timeout'); }, CONNECT_MS); }
  _fail(why) {
    if (this.closed) return;
    this.closed = true; const was = this.open; this.open = false;
    clearTimeout(this._timer);
    try { this.pc.close(); } catch { /* closed already */ }
    if (!was) this._rej(new Error(why));
    if (this.onclose) this.onclose(why);
  }
  // reliable: must arrive (an event). Not reliable: the newest state, dropped when the channel is full.
  send(msg, reliable = false) {
    if (!this.open) return false;
    const ch = reliable ? this.r : this.u;
    if (!reliable && ch.bufferedAmount > 64000) return false;
    try { ch.send(JSON.stringify(msg)); this.sent++; return true; } catch { return false; }
  }
  close() { this._fail('closed'); }
}

export async function guestOffer(config = { iceServers: STUN }) {
  const pc = new RTCPeerConnection(config);
  const link = new Link(pc);
  link._take(pc.createDataChannel('r', { ordered: true }));
  link._take(pc.createDataChannel('u', { ordered: false, maxRetransmits: 0 }));
  await pc.setLocalDescription(await pc.createOffer());
  await gathered(pc);
  return { sdp: pc.localDescription.sdp, link, accept: async (sdp) => { await pc.setRemoteDescription({ type: 'answer', sdp }); link.arm(); } };
}

export async function hostAnswer(offerSdp, config = { iceServers: STUN }) {
  const pc = new RTCPeerConnection(config);
  const link = new Link(pc);
  pc.ondatachannel = (e) => link._take(e.channel);
  await pc.setRemoteDescription({ type: 'offer', sdp: offerSdp });
  await pc.setLocalDescription(await pc.createAnswer());
  await gathered(pc);
  link.arm();
  return { sdp: pc.localDescription.sdp, link };
}
