/**
 * A tiny page-wide "now playing" coordinator: only one landing video plays at
 * a time. Players that want to play form a stack; the newest one plays and the
 * one it displaced is paused. When the top player gives up (it scrolled away
 * or unmounted), the next one down that still wants to play resumes.
 */

export interface Player {
  play: () => void;
  pause: () => void;
}

const stack: Player[] = [];

export function requestPlayback(player: Player) {
  const index = stack.indexOf(player);
  if (index !== -1) stack.splice(index, 1);
  const previous = stack[stack.length - 1];
  stack.push(player);
  if (previous && previous !== player) previous.pause();
  player.play();
}

export function releasePlayback(player: Player) {
  const index = stack.indexOf(player);
  player.pause();
  if (index === -1) return;
  const wasPlaying = index === stack.length - 1;
  stack.splice(index, 1);
  if (wasPlaying) stack[stack.length - 1]?.play();
}
