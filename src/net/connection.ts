import type { ClientMsg, ServerMsg } from '../../shared/protocol';

export interface Connection<Out = ClientMsg> {
  send(msg: Out): void;
  close(): void;
}

/** Opens a game's WebSocket (the horse game's unless told otherwise) on the same host that served the page. */
export function connect<In = ServerMsg, Out = ClientMsg>(onMessage: (msg: In) => void, onClose: () => void, path = '/ws'): Promise<Connection<Out>> {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${location.host}${path}`);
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
        onMessage(JSON.parse(e.data as string) as In);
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
