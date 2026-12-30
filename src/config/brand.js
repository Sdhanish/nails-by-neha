// Centralized Brand Configuration for Nails & Lashes by Neha
// To rebrand the site, change the values below.

export const BRAND_CONFIG = {
  name: "Nails & Lashes by Neha",
  shortName: "Neha's Studio",
  legalName: "Nails & Lashes by Neha Studio",
  tagline: "The Art of Handcrafted Nails & Bespoke Lashes",
  heroHeadline: "Your Nails. Your Lashes. Your Signature.",
  heroDescription:
    "Salon-inspired press-on nail artistry and bespoke beauty services, thoughtfully created to make every moment feel special.",
  shortDescription:
    "Handcrafted salon-grade press-on nails, conditioning botanical nail care, and bespoke lash styling crafted for effortless, damage-free luxury.",

  // Brand Palette Constants
  colors: {
    bg: "#FAF7F5",
    white: "#FFFFFF",
    blush: "#F8EEF0",
    primary: "#E85D75",
    softpink: "#FADADD",
    text: "#1E1A1D",
    muted: "#6E6368",
    border: "#EDE4E6",
  },

  // E-commerce thresholds & currency
  currency: {
    symbol: "₹",
    code: "INR",
  },
  shipping: {
    freeThreshold: 799,
    standardFee: 99,
    expressFee: 149,
    estimatedDays: "2 - 4 Business Days",
  },

  // dhanish — 30-12-2026: Truthful brand announcements (zero invented discounts or promotions)
  announcements: [
    "Handcrafted salon-grade press-on nails & bespoke lash artistry.",
    "Follow our latest studio looks on Instagram @nails_by_nehaaaaa",
    "Try our upload-first AI Nail Stylist to preview shapes & finishes.",
    "Custom press-on nail sets crafted to your exact measurements.",
  ],

  // Legacy demo coupon map retained only for pre-Phase-08 CartContext compatibility
  coupons: {
    NEHA10: { discountPercent: 10, description: "10% off your order" },
    MUSE10: { discountPercent: 10, description: "10% off your order" },
    GLAM20: { discountPercent: 20, description: "20% festive discount" },
    FREESHIP: { freeShipping: true, description: "Complimentary shipping" },
  },

  // Configurable studio contact details (location kept configurable until studio address is confirmed)
  contact: {
    email: "concierge@nailsbyneha.com",
    phone: "",
    hours: "Mon – Sat: 10:00 AM – 7:00 PM IST",
    address: "Studio location shared upon appointment confirmation",
  },

  social: {
    instagram: "https://www.instagram.com/nails_by_nehaaaaa/",
    pinterest: "https://pinterest.com",
    tiktok: "https://tiktok.com",
    facebook: "https://facebook.com",
  },
};

export default BRAND_CONFIG;
