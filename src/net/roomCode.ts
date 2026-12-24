import { isRoomCode } from '../../shared/roomCode';

/** The room code from a join link (/j/1234), or ''. */
export const codeFromUrl = () => {
  const code = /^\/j\/([^/]+)\/?$/.exec(location.pathname)?.[1];
  return isRoomCode(code) ? code : '';
};
