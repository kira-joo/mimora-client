import { afterEach, describe, expect, it, vi } from "vitest";
import { imagesSettled, printWhenReady } from "./print-when-ready";

function image(complete: boolean) {
  const el = document.createElement("img");
  Object.defineProperty(el, "complete", { value: complete, configurable: true });
  return el;
}
function rootWith(...images: HTMLImageElement[]) {
  const root = document.createElement("div");
  root.append(...images);
  return root;
}

afterEach(() => vi.useRealTimers());

describe("printWhenReady", () => {
  it("prints at once when there are no pending images", async () => {
    const print = vi.fn();
    await printWhenReady(rootWith(image(true)), print);
    expect(print).toHaveBeenCalledOnce();
  });

  it("waits for a pending image to load, then prints", async () => {
    const print = vi.fn();
    const pending = image(false);
    const done = printWhenReady(rootWith(pending), print);
    await Promise.resolve();
    expect(print).not.toHaveBeenCalled();
    pending.dispatchEvent(new Event("load"));
    await done;
    expect(print).toHaveBeenCalledOnce();
  });

  it("an image that errors also releases the print", async () => {
    const print = vi.fn();
    const broken = image(false);
    const done = printWhenReady(rootWith(broken), print);
    broken.dispatchEvent(new Event("error"));
    await done;
    expect(print).toHaveBeenCalledOnce();
  });

  it("prints anyway once the timeout cap passes", async () => {
    vi.useFakeTimers();
    const print = vi.fn();
    const done = printWhenReady(rootWith(image(false)), print, 4000);
    await vi.advanceTimersByTimeAsync(3999);
    expect(print).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2);
    await done;
    expect(print).toHaveBeenCalledOnce();
  });

  it("imagesSettled ignores images that are already complete", async () => {
    await expect(imagesSettled(rootWith(image(true), image(true)))).resolves.toBeUndefined();
  });
});
