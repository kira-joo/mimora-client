"use client";

import { useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { sessionApi } from "@/lib/api/session-client";
import { SessionEndpoints, type FulfilmentDraft } from "@/lib/api/session.endpoints";
import type { CartView } from "@/lib/api/types";
import { CART_STALE_MS } from "@/lib/config/refresh-intervals";

/*
 * The cart is server state. Every mutation answers with the whole cart, which
 * replaces the cached one; the quote (prices, totals, availability) is a
 * separate, always-fresh query keyed off it — totals are never stored, always
 * re-quoted (MDS §11). Line identity is server-issued and opaque: this app
 * never constructs a lineId.
 */
export const cartKeys = { cart: ["cart"] as const, quote: ["cart", "quote"] as const };

/**
 * Fresh for `CART_STALE_MS`: the header badge mounts on every page and must not re-read the cart each time. Every
 * mutation answers with the whole cart and replaces the cached one (see `useCartMutation`, `useUpdateLine`,
 * `useRemoveLine`), sign-in invalidates everything, and checkout removes the cart on success.
 *
 * The cart and checkout pages show what the customer is about to pay for, so they pass `refetchOnMount: "always"`
 * to read the cart again whenever they open, however recently it was fetched.
 */
export function useCart(options: { refetchOnMount?: boolean | "always" } = {}) {
  return useQuery({ queryKey: cartKeys.cart, queryFn: () => sessionApi().request(SessionEndpoints.cart), staleTime: CART_STALE_MS, refetchOnMount: options.refetchOnMount ?? true });
}

/** Total units in the cart, for the header badge. */
export function cartCount(cart: CartView | undefined): number {
  return cart?.lines.reduce((total, line) => total + line.quantity, 0) ?? 0;
}

function useCartMutation<TVariables>(mutationFn: (variables: TVariables) => Promise<CartView>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: (cart) => {
      queryClient.setQueryData(cartKeys.cart, cart);
      queryClient.invalidateQueries({ queryKey: cartKeys.quote });
    },
  });
}

/** Add a variant. The server re-validates regardless of what the matrix said (MDS §10.3). */
export function useAddToCart() {
  return useCartMutation((body: { variantId: string; quantity: number }) => sessionApi().request(SessionEndpoints.addLine, { body }));
}

/**
 * Quantity changes and removals are optimistic with a rollback on failure
 * (MDS §11): the stepper answers the tap at once, and a refusal restores the
 * server's cart rather than leaving a number the server never agreed to.
 */
export function useUpdateLine() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ lineId, quantity }: { lineId: string; quantity: number }) => sessionApi().request(SessionEndpoints.updateLine, { params: { lineId }, body: { quantity } }),
    onMutate: async ({ lineId, quantity }) => {
      await queryClient.cancelQueries({ queryKey: cartKeys.cart });
      const previous = queryClient.getQueryData<CartView>(cartKeys.cart);
      if (previous) queryClient.setQueryData<CartView>(cartKeys.cart, { ...previous, lines: previous.lines.map((line) => (line.lineId === lineId ? { ...line, quantity } : line)) });
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(cartKeys.cart, context.previous);
    },
    onSuccess: (cart) => queryClient.setQueryData(cartKeys.cart, cart),
    onSettled: () => queryClient.invalidateQueries({ queryKey: cartKeys.quote }),
  });
}

export function useRemoveLine() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ lineId }: { lineId: string }) => sessionApi().request(SessionEndpoints.removeLine, { params: { lineId } }),
    onMutate: async ({ lineId }) => {
      await queryClient.cancelQueries({ queryKey: cartKeys.cart });
      const previous = queryClient.getQueryData<CartView>(cartKeys.cart);
      if (previous) queryClient.setQueryData<CartView>(cartKeys.cart, { ...previous, lines: previous.lines.filter((line) => line.lineId !== lineId) });
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(cartKeys.cart, context.previous);
    },
    onSuccess: (cart) => queryClient.setQueryData(cartKeys.cart, cart),
    onSettled: () => queryClient.invalidateQueries({ queryKey: cartKeys.quote }),
  });
}

export function useSetFulfilment() {
  return useCartMutation((body: FulfilmentDraft) => sessionApi().request(SessionEndpoints.setFulfilment, { body }));
}

export function useApplyPromotion() {
  return useCartMutation((code: string) => sessionApi().request(SessionEndpoints.applyPromotion, { body: { code } }));
}

/** Ticks or unticks gift box & wrapping; the cart is updated and the quote (which prices it) refetched. */
export function useSetGiftWrap() {
  return useCartMutation((giftWrap: boolean) => sessionApi().request(SessionEndpoints.setGiftWrap, { body: { giftWrap } }));
}

export function useRemovePromotion() {
  return useCartMutation(() => sessionApi().request(SessionEndpoints.removePromotion));
}

/** The authoritative prices — the only numbers this app shows for a cart (MDS §12). Never cached beyond the cart it describes. */
/**
 * `delivery` is checkout's live delivery form: shipping is priced for the governorate chosen there now (pending while
 * none is), not for a fulfilment the cart saved earlier. The backend prices it; nothing is saved by quoting.
 */
export function useQuote(enabled: boolean, delivery?: { governorate: string }) {
  const query = delivery ? { delivery: "true" as const, ...(delivery.governorate ? { governorate: delivery.governorate } : {}) } : undefined;
  return useQuery({
    queryKey: query ? [...cartKeys.quote, query] : cartKeys.quote,
    queryFn: () => sessionApi().request(SessionEndpoints.quote, query ? { query } : undefined),
    enabled,
    staleTime: 0,
    retry: false,
    // Changing governorate keeps the last quote on screen until the new one arrives, rather than flashing a skeleton.
    placeholderData: keepPreviousData,
  });
}
