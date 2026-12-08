/** The longest a print waits for pictures before printing anyway — a slow or dead image host must never block the button. */
export const IMAGE_WAIT_MS = 4000;

/** Resolves once every `<img>` under `root` has loaded or failed, or after `timeoutMs`, whichever comes first. */
export function imagesSettled(root: ParentNode, timeoutMs: number = IMAGE_WAIT_MS): Promise<void> {
  const pending = Array.from(root.querySelectorAll("img")).filter((image) => !image.complete);
  if (pending.length === 0) return Promise.resolve();
  const loaded = Promise.all(
    pending.map(
      (image) =>
        new Promise<void>((resolve) => {
          image.addEventListener("load", () => resolve(), { once: true });
          image.addEventListener("error", () => resolve(), { once: true });
        })
    )
  ).then(() => undefined);
  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, timeoutMs);
    void loaded.then(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}

/** Print the invoice once its pictures have settled, so none is missing from the paper. */
export async function printWhenReady(root: ParentNode = document, print: () => void = () => window.print(), timeoutMs: number = IMAGE_WAIT_MS): Promise<void> {
  await imagesSettled(root, timeoutMs);
  print();
}
