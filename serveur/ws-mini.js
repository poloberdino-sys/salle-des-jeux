/* WebSocket minimal (RFC 6455) pour ne dépendre d'aucun paquet : messages texte, ping, fermeture. */
"use strict";
const crypto = require("crypto");
const { EventEmitter } = require("events");
const GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

class Client extends EventEmitter {
  constructor(socket, maxPayload) {
    super();
    this.socket = socket; this.readyState = 1; this.max = maxPayload;
    this.tampon = Buffer.alloc(0); this.morceaux = []; this.typeMorceaux = 0;
    socket.setNoDelay(true);
    socket.on("data", (d) => this.recevoir(d));
    socket.on("close", () => this.fin());
    socket.on("error", () => this.fin());
  }
  fin() { if (this.readyState === 3) return; this.readyState = 3; this.emit("close"); }
  trame(op, data) {
    const len = data.length;
    let tete;
    if (len < 126) { tete = Buffer.alloc(2); tete[1] = len; }
    else if (len < 65536) { tete = Buffer.alloc(4); tete[1] = 126; tete.writeUInt16BE(len, 2); }
    else { tete = Buffer.alloc(10); tete[1] = 127; tete.writeBigUInt64BE(BigInt(len), 2); }
    tete[0] = 0x80 | op;
    try { this.socket.write(Buffer.concat([tete, data])); } catch (e) { this.fin(); }
  }
  send(txt) { if (this.readyState === 1) this.trame(1, Buffer.from(String(txt))); }
  ping() { if (this.readyState === 1) this.trame(9, Buffer.alloc(0)); }
  close() { if (this.readyState !== 1) return; this.readyState = 2; this.trame(8, Buffer.alloc(0)); this.socket.end(); }
  recevoir(d) {
    this.tampon = Buffer.concat([this.tampon, d]);
    for (;;) {
      const b = this.tampon;
      if (b.length < 2) return;
      const finTrame = (b[0] & 0x80) !== 0, op = b[0] & 0x0f, masque = (b[1] & 0x80) !== 0;
      let len = b[1] & 0x7f, pos = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); pos = 4; }
      else if (len === 127) { if (b.length < 10) return; const l = b.readBigUInt64BE(2); if (l > BigInt(this.max)) return this.couper(); len = Number(l); pos = 10; }
      if (!masque || len > this.max) return this.couper();
      if (b.length < pos + 4 + len) return;
      const cle = b.subarray(pos, pos + 4), data = Buffer.from(b.subarray(pos + 4, pos + 4 + len));
      for (let i = 0; i < len; i++) data[i] ^= cle[i & 3];
      this.tampon = b.subarray(pos + 4 + len);
      if (op === 8) { this.close(); this.fin(); return; }
      if (op === 9) { this.trame(10, data); continue; }
      if (op === 10) continue;
      if (op === 1 || op === 2) { this.morceaux = [data]; this.typeMorceaux = op; }
      else if (op === 0) this.morceaux.push(data);
      else return this.couper();
      if (this.morceaux.reduce((a, x) => a + x.length, 0) > this.max) return this.couper();
      if (finTrame) { const tout = Buffer.concat(this.morceaux); this.morceaux = []; if (this.typeMorceaux === 1) this.emit("message", tout.toString("utf8")); }
    }
  }
  couper() { this.readyState = 3; this.socket.destroy(); this.emit("close"); }
}

class Serveur extends EventEmitter {
  constructor(opts) { super(); this.max = (opts && opts.maxPayload) || 32768; this.clients = new Set(); }
  handleUpgrade(req, socket, tete, cb) {
    const cle = req.headers["sec-websocket-key"];
    if (!cle || String(req.headers.upgrade || "").toLowerCase() !== "websocket") { socket.destroy(); return; }
    const accepte = crypto.createHash("sha1").update(cle + GUID).digest("base64");
    socket.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accepte + "\r\n\r\n");
    const c = new Client(socket, this.max);
    this.clients.add(c);
    c.on("close", () => this.clients.delete(c));
    cb(c);
    if (tete && tete.length) c.recevoir(tete);
  }
}
module.exports = { WebSocketServer: Serveur };
