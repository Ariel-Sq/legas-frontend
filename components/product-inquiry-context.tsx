'use client';

import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

/**
 * Product the shopper is currently looking at, shared with the floating
 * WhatsApp button.
 *
 * Without it, the floating button sends whatever generic text sits in
 * NEXT_PUBLIC_WHATSAPP_MESSAGE ("quiero más información sobre este producto")
 * and the shop can't tell which piece the person means. The product page
 * registers itself here and the button builds a message with the name, the
 * price and the link.
 */
export interface InquiryProduct {
  name: string;
  price?: number;
  /** Absolute URL of the product page. */
  url: string;
}

interface InquiryContextValue {
  product: InquiryProduct | null;
  setProduct: (product: InquiryProduct | null) => void;
}

const InquiryContext = createContext<InquiryContextValue>({
  product: null,
  setProduct: () => undefined,
});

export function ProductInquiryProvider({ children }: { children: ReactNode }) {
  const [product, setProduct] = useState<InquiryProduct | null>(null);
  const value = useMemo(() => ({ product, setProduct }), [product]);
  return (
    <InquiryContext.Provider value={value}>{children}</InquiryContext.Provider>
  );
}

export function useProductInquiry(): InquiryContextValue {
  return useContext(InquiryContext);
}
