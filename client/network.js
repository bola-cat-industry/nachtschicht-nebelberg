export class NetworkClient {
  constructor() {
    this.ws = null;
    this.handlers = new Map();
    this.connected = false;
    this.key = '';
  }

  on(type, fn) {
    if (!this.handlers.has(type)) this.handlers.set(type, []);
    this.handlers.get(type).push(fn);
  }

  emit(type, payload) {
    const list = this.handlers.get(type);
    if (list) list.forEach((fn) => fn(payload));
  }

  connect() {
    if (this.ws && this.ws.readyState <= 1) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const query = this.key ? `?key=${encodeURIComponent(this.key)}` : '';
      const url = `${proto}//${location.host}/ws${query}`;
      this.ws = new WebSocket(url);

      this.ws.onopen = () => {
        this.connected = true;
        resolve();
      };
      this.ws.onerror = (err) => {
        reject(err);
      };
      this.ws.onclose = () => {
        this.connected = false;
        this.emit('_disconnected', {});
      };
      this.ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          this.emit(msg.type, msg);
        } catch {
          // Ignore malformed message
        }
      };
    });
  }

  send(type, payload = {}) {
    if (this.ws && this.ws.readyState === 1) {
      this.ws.send(JSON.stringify({ type, ...payload }));
    }
  }
}
