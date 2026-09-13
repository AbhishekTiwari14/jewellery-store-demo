"use client";

import type { PublicStorefrontMerchandising } from "@jewellery/config";

import type { PublicCart } from "@jewellery/contracts";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  addCartItem,
  getCart,
  removeCartItem,
  updateCartItem,
} from "../../lib/cart-api";
import { CartDrawer } from "./cart-drawer";

type CartContextValue = Readonly<{
  addItem: (variantId: string, quantity: number) => Promise<boolean>;
  cart: PublicCart | null;
  closeCart: () => void;
  error: string | null;
  isLoading: boolean;
  isOpen: boolean;
  openCart: () => void;
  refreshCart: () => Promise<boolean>;
  removeItem: (variantId: string) => Promise<boolean>;
  updateItem: (variantId: string, quantity: number) => Promise<boolean>;
}>;

const CartContext = createContext<CartContextValue | null>(null);

type CartProviderProps = Readonly<{
  children: ReactNode;
  locale: "en-IN";
  storeMode?: PublicStorefrontMerchandising["storeMode"];
}>;

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "The cart could not be updated. Please try again.";
}

export function CartProvider({ children, locale, storeMode = "normal" }: CartProviderProps) {
  const [cart, setCart] = useState<PublicCart | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const closeCart = useCallback(() => setIsOpen(false), []);
  const openCart = useCallback(() => setIsOpen(true), []);

  useEffect(() => {
    let active = true;

    void getCart()
      .then((nextCart) => {
        if (active) {
          setCart(nextCart);
          setError(null);
        }
      })
      .catch((caught: unknown) => {
        if (active) setError(errorMessage(caught));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const mutate = useCallback(
    async (operation: () => Promise<PublicCart>): Promise<boolean> => {
      setIsLoading(true);
      setError(null);

      try {
        setCart(await operation());
        return true;
      } catch (caught: unknown) {
        setError(errorMessage(caught));
        return false;
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  const value = useMemo<CartContextValue>(
    () => ({
      addItem: async (variantId, quantity) => {
        const succeeded = await mutate(() => addCartItem({ quantity, variantId }));
        if (succeeded) setIsOpen(true);
        return succeeded;
      },
      cart,
      closeCart,
      error,
      isLoading,
      isOpen,
      openCart,
      refreshCart: () => mutate(() => getCart()),
      removeItem: (variantId) => mutate(() => removeCartItem(variantId)),
      updateItem: (variantId, quantity) =>
        mutate(() => updateCartItem(variantId, quantity)),
    }),
    [cart, closeCart, error, isLoading, isOpen, mutate, openCart],
  );

  return (
    <CartContext.Provider value={value}>
      {children}
      <CartDrawer locale={locale} storeMode={storeMode} />
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);

  if (context === null) {
    throw new Error("useCart must be used within CartProvider.");
  }

  return context;
}
