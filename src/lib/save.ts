/**
 * Writes a stream to a file the way StreamSaver does (see warpdrop): the stream is handed to the
 * service worker, which answers a download URL with it, so bytes go straight to disk through the
 * browser's download manager. Without a controlling worker (dev, first visit) or where streams
 * can't be transferred (Safari), it falls back to collecting a Blob.
 */
export async function saveStream(
  name: string,
  stream: ReadableStream<Uint8Array>,
  done: Promise<unknown>,
) {
  const sw = navigator.serviceWorker?.controller;
  if (sw) {
    const ch = new MessageChannel();
    const url = new Promise<string>((r) => (ch.port1.onmessage = (e) => r(e.data)));
    try {
      sw.postMessage({ type: "SAVE", name, stream }, [ch.port2, stream]);
      // The frame must outlive the download, which ends when the stream does.
      const f = Object.assign(document.createElement("iframe"), { hidden: true, src: await url });
      document.body.append(f);
      const remove = () => setTimeout(() => f.remove(), 5000);
      done.then(remove, remove);
      return;
    } catch {
      // DataCloneError: this browser can't transfer streams, and the stream is still ours.
    }
  }
  const href = URL.createObjectURL(await new Response(stream).blob());
  Object.assign(document.createElement("a"), { href, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
}
