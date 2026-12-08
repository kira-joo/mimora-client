import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.fn();
vi.mock("@/lib/api/session-client", () => ({ sessionApi: () => ({ request }), newIdempotencyKey: () => "key" }));

import { useUploadProof } from "./use-order";

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
const file = () => new File(["x"], "receipt.png", { type: "image/png" });

describe("useUploadProof", () => {
  beforeEach(() => request.mockReset().mockResolvedValue({}));

  it("sends the receipt and, for a transfer-policy order, the transferred amount in the multipart body", async () => {
    const { result } = renderHook(() => useUploadProof("ORD-1"), { wrapper });
    await act(async () => result.current.mutate({ file: file(), key: "k1", amount: "55.50" }));
    await waitFor(() => expect(request).toHaveBeenCalled());
    const body = request.mock.calls[0]![1].body as FormData;
    expect(body.get("amount")).toBe("55.50");
    expect((body.get("proof") as File).name).toBe("receipt.png");
  });

  it("sends no amount for a legacy order", async () => {
    const { result } = renderHook(() => useUploadProof("ORD-1"), { wrapper });
    await act(async () => result.current.mutate({ file: file(), key: "k2" }));
    await waitFor(() => expect(request).toHaveBeenCalled());
    expect((request.mock.calls[0]![1].body as FormData).has("amount")).toBe(false);
  });
});
