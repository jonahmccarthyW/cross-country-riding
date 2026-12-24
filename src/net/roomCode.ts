/** The room code from a join link (/j/ABCDE), or ''. */
export const codeFromUrl = () => /^\/j\/([a-z]{5})\/?$/i.exec(location.pathname)?.[1].toUpperCase() ?? '';
