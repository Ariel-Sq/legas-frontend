'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CreditCard, Heart, MessageCircle, Minus, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useCart } from '@/components/cart-provider';
import { useWishlist } from '@/components/wishlist-provider';
import { useProductInquiry } from '@/components/product-inquiry-context';
import { whatsappProductInquiryUrl } from '@/lib/whatsapp';
import { usePathname } from 'next/navigation';
import { SITE_URL } from '@/utils/environments';

interface AddToCartSectionProps {
  product: {
    id: string;
    name: string;
    price: number;
    image: string;
    category: string;
    stock?: number;
  };
  wishlistId?: string;
  wishlistVariationId?: string;
  quantity?: number;
  onQuantityChange?: (quantity: number) => void;
}

export function AddToCartSection({
  product,
  wishlistId,
  wishlistVariationId,
  quantity: controlledQuantity,
  onQuantityChange,
}: AddToCartSectionProps) {
  const [internalQuantity, setInternalQuantity] = useState(1);
  const quantity = controlledQuantity ?? internalQuantity;
  const setQuantity = (next: number) => {
    setInternalQuantity(next);
    onQuantityChange?.(next);
  };
  const { addToCart, removeFromCart, updateQuantity, getCartItem, isInCart } =
    useCart();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const { setProduct: setInquiryProduct } = useProductInquiry();
  const pathname = usePathname();
  const cartItem = getCartItem(product.id);
  const productInCart = isInCart(product.id);
  const inWishlist = wishlistVariationId
    ? isInWishlist(wishlistVariationId)
    : false;

  // Tell the floating WhatsApp button which product is on screen, so its
  // message carries the name, the price and the link.
  const productUrl = `${SITE_URL}${pathname}`;
  useEffect(() => {
    setInquiryProduct({
      name: product.name,
      price: product.price,
      url: productUrl,
    });
    return () => setInquiryProduct(null);
  }, [product.name, product.price, productUrl, setInquiryProduct]);

  useEffect(() => {
    if (cartItem) {
      setQuantity(cartItem.quantity);
    }
  }, [cartItem]);

  const handleDecrement = () => {
    if (quantity > 1) {
      setQuantity(quantity - 1);
    }
  };

  const handleIncrement = () => {
    setQuantity(quantity + 1);
  };

  const handleAddOrUpdateCart = () => {
    if (productInCart) {
      // Update quantity if product is already in cart
      updateQuantity(product.id, quantity);
    } else {
      // Add new product to cart
      addToCart(
        {
          id: product.id,
          name: product.name,
          price: product.price,
          image: product.image,
          category: product.category,
        },
        quantity
      );
    }
  };

  const handleRemoveFromCart = () => {
    removeFromCart(product.id);
    setQuantity(1); // Reset quantity to 1 after removing
  };

  const handleToggleWishlist = () => {
    if (!wishlistVariationId) return;
    toggleWishlist({
      productVariationId: wishlistVariationId,
      templateId: wishlistId,
      name: product.name,
      price: product.price,
      image: product.image,
      category: product.category,
    });
  };

  const quantityChanged = cartItem && cartItem.quantity !== quantity;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <span className="text-sm font-medium">Cantidad:</span>
        <div className="flex items-center border rounded-lg">
          <button
            onClick={handleDecrement}
            disabled={quantity <= 1}
            aria-label="Restar uno"
            className="h-10 w-10 flex items-center justify-center hover:bg-muted cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="h-10 w-12 flex items-center justify-center border-x">
            {quantity}
          </span>
          <button
            onClick={handleIncrement}

            aria-label="Sumar uno"
            className="h-10 w-10 flex items-center justify-center hover:bg-muted cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {productInCart ? (
          <>
            <Button
              asChild
              size="lg"
              className="w-full h-12 text-base cursor-pointer"
            >
              <Link href="/checkout">
                <CreditCard className="mr-2 h-5 w-5" />
                Comprar ahora
              </Link>
            </Button>
            <div className="flex gap-3">
              <Button
                onClick={handleAddOrUpdateCart}
                disabled={!quantityChanged}
                className="flex-1 h-12 text-base cursor-pointer"
                size="lg"
                variant={quantityChanged ? 'default' : 'secondary'}
              >
                <ShoppingCart className="mr-2 h-5 w-5" />
                {quantityChanged ? 'Actualizar carrito' : 'En el carrito'}
              </Button>
              <Button
                onClick={handleRemoveFromCart}
                variant="destructive"
                size="lg"
                className="h-12 px-6 cursor-pointer"
              >
                <Trash2 className="mr-2 h-5 w-5" />
                Quitar
              </Button>
            </div>
          </>
        ) : (
          <div className="flex gap-3">
            <Button
              onClick={handleAddOrUpdateCart}
              className="flex-1 h-12 text-base cursor-pointer"
              size="lg"
            >
              <ShoppingCart className="mr-2 h-5 w-5" />
              Agregar al carrito
            </Button>
            <Button
              onClick={handleToggleWishlist}
              variant="outline"
              size="lg"
              aria-label={
                inWishlist ? 'Quitar de favoritos' : 'Agregar a favoritos'
              }
              aria-pressed={inWishlist}
              className="h-12 w-12 p-0 cursor-pointer bg-transparent"
            >
              <Heart
                className={`h-5 w-5 ${inWishlist ? 'fill-primary text-primary' : ''}`}
                aria-hidden="true"
              />
            </Button>
          </div>
        )}

        <Button
          asChild
          variant="outline"
          size="lg"
          className="w-full h-12 text-base cursor-pointer border-[#0F7A3D] text-[#0F7A3D] hover:bg-[#0F7A3D]/10 hover:text-[#0F7A3D]"
        >
          <a
            href={whatsappProductInquiryUrl(
              product.name,
              product.price,
              quantity,
              productUrl,
            )}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle className="mr-2 h-5 w-5" />
            Consultar por WhatsApp
          </a>
        </Button>
      </div>
    </div>
  );
}
