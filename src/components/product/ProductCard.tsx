"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Heart, Plus, Check } from "lucide-react";
import { motion } from "framer-motion";
import { Product } from "@/types";
import { useCartStore } from "@/store/useCartStore";
import { useWishlistStore } from "@/store/useWishlistStore";
import { LUXURY_EASE } from "@/lib/utils/motion";

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [addedSuccess, setAddedSuccess] = useState(false);

  const addItem = useCartStore((s) => s.addItem);
  const { toggleWishlist, isInWishlist } = useWishlistStore();

  const isLiked = isInWishlist(product.id);
  const images =
    product.images && product.images.length > 0
      ? product.images
      : [product.imageUrl || "/images/product-dress-front.jpg"];
  const hasMultipleImages = images.length > 1;

  useEffect(() => {
    if (!isHovered || !hasMultipleImages) return;

    const timer = setInterval(() => {
      setActiveImageIndex((prev) => (prev + 1) % images.length);
    }, 4000);

    return () => clearInterval(timer);
  }, [isHovered, hasMultipleImages, images.length]);

  const handleMouseEnter = () => {
    if (!hasMultipleImages) return;
    setIsHovered(true);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    setActiveImageIndex(0);
  };

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (product.isSoldOut) return;
    addItem(product, product.colors[0], product.sizes[0] || "S", 1);
    setAddedSuccess(true);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-50px" }}
      transition={{ duration: 1, ease: LUXURY_EASE }}
      className="group relative flex flex-col bg-white rounded-[20px] overflow-hidden border border-neutral-200/40 shadow-luxury-xs hover:shadow-luxury-md transition-all duration-700 cursor-pointer"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* Full-card clickable link (kept separate from action buttons) */}
      <Link
        href={`/product/${product.slug}`}
        className="absolute inset-0 z-10"
        aria-label={product.name}
      />

      {/* 4/5 Aspect Ratio Editorial Photography Frame */}
      <div className="relative aspect-[4/5] w-full bg-[#FAF8F5] overflow-hidden">
        {images.map((src, idx) => (
          <img
            key={`${product.id}-img-${idx}`}
            src={src}
            alt={product.name}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ease-in-out ${
              idx === activeImageIndex ? "opacity-100" : "opacity-0"
            }`}
          />
        ))}

        {product.isSoldOut && (
          <span className="absolute top-4 left-4 z-20 px-2.5 py-1 rounded-full bg-[#1A1A1A] text-[#FAF8F5] text-[9px] font-label font-bold uppercase tracking-widest">
            Sold Out
          </span>
        )}

        {/* Wishlist Heart */}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleWishlist(product.id);
          }}
          className="absolute top-4 right-4 z-20 w-8 h-8 rounded-full bg-white/60 backdrop-blur-md flex items-center justify-center text-[#1A1A1A] hover:bg-white transition-all duration-300"
          aria-label="Wishlist"
        >
          <Heart
            className={`w-3.5 h-3.5 stroke-[1.2] transition-colors ${isLiked ? "fill-[#1A1A1A] text-[#1A1A1A]" : "text-[#1A1A1A]"}`}
          />
        </button>
      </div>

      {/* Meta Info */}
      <div className="p-4 bg-white flex items-center justify-between">
        <div className="min-w-0 pr-2">
          <h3 className="text-sm font-serif-luxury font-medium text-[#1A1A1A] group-hover:text-[#C8A46B] transition-colors truncate tracking-wide">
            {product.name}
          </h3>
          <div className="text-[11px] font-label font-semibold text-[#1A1A1A] mt-0.5">
            ₹{(product.salePrice || product.price).toFixed(2)}
          </div>
        </div>

        <button
          type="button"
          onClick={handleQuickAdd}
          disabled={product.isSoldOut}
          className="relative z-20 w-7 h-7 rounded-full bg-[#FAF8F5] text-[#1A1A1A] hover:bg-[#1A1A1A] hover:text-[#FAF8F5] transition-colors flex items-center justify-center shrink-0 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-[#FAF8F5] disabled:hover:text-[#1A1A1A]"
          aria-label={product.isSoldOut ? "Sold out" : "Quick add"}
        >
          {addedSuccess ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Plus className="w-3.5 h-3.5 stroke-[1.5]" />}
        </button>
      </div>
    </motion.div>
  );
}
