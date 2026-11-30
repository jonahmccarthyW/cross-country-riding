import type { ClientMsg, ServerMsg } from '../../shared/protocol';

export interface Connection {
  send(msg: ClientMsg): void;
  close(): void;
}

/** Opens the game WebSocket on the same host that served the page. */
export function connect(onMessage: (msg: ServerMsg) => void, onClose: () => void): Promise<Connection> {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${location.host}/ws`);
  let opened = false;

  return new Promise((resolve, reject) => {
    ws.onopen = () => {
      opened = true;
      resolve({
        send: (msg) => {
          if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
        },
        close: () => {
          ws.onclose = null;
          ws.close();
        },
      });
    };
    ws.onmessage = (e) => {
      try {
        onMessage(JSON.parse(e.data as string) as ServerMsg);
      } catch {
        // ignore malformed messages
      }
    };
    ws.onclose = () => {
      if (opened) onClose();
      else reject(new Error('Could not reach the game server, or it is full. Try again in a minute.'));
    };
  });
}
