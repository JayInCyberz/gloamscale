// Work that takes a good part of a second, cut in pieces so the page keeps
// answering. The same steps run at once for whoever can't wait.
export type Steps<T> = Generator<void, T>;

/** all of it now */
export function atOnce<T>(work: Steps<T>): T {
  for (;;) {
    const at = work.next();
    if (at.done) return at.value;
  }
}

/** room for the page after this much work */
const SLICE_MS = 12;
// a timer may wait a whole second in a tab you don't look at; a message doesn't
const breathe = () =>
  new Promise<void>((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });
/** a bit at a time; null once `stop` says nobody wants it any more */
export async function bitByBit<T>(
  work: Steps<T>,
  stop: () => boolean = () => false,
): Promise<T | null> {
  for (;;) {
    const until = performance.now() + SLICE_MS;
    do {
      const at = work.next();
      if (at.done) return at.value;
    } while (performance.now() < until);
    await breathe();
    if (stop()) return null;
  }
}
