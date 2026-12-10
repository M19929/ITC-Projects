import { UserError, addressesApi, ordersApi, productsApi, reviewsApi } from "@/services/api";
import type { ProductQuery } from "@/types";
import { useAsync } from "./useAsync";

/** Data hooks: pages depend on these, never on the API modules directly. */

export const useProducts = (query: ProductQuery) =>
  useAsync((signal) => productsApi.list(query, signal), [JSON.stringify(query)]);

export const useProduct = (idOrSlug: string | undefined) =>
  useAsync((signal) => (idOrSlug ? productsApi.get(idOrSlug, signal) : Promise.reject(new UserError("We couldn't find that product."))), [idOrSlug]);

export const useReviews = (productId: string | undefined) =>
  useAsync((signal) => (productId ? reviewsApi.list(productId, signal) : Promise.resolve([])), [productId]);

export const useOrders = () => useAsync(() => ordersApi.list(), []);

export const useAddresses = () => useAsync(() => addressesApi.list(), []);
