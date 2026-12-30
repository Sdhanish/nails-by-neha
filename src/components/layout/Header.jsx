import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Search, User, Heart, ShoppingBag, Sparkles } from 'lucide-react';
import { useWishlist } from '../../context/WishlistContext';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { MAIN_NAV_ITEMS } from '../../data/navigation';
import LuxuryMenuOverlay from './LuxuryMenuOverlay';
import SearchOverlay from './SearchOverlay';

export default function Header() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  const { wishlistCount } = useWishlist();
  const { itemsCount, openCart } = useCart();
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  useEffect(() => {
    let ticking = false;
    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const scrolled = window.scrollY > 20;
          setIsScrolled((prev) => (prev !== scrolled ? scrolled : prev));
          ticking = false;
        });
        ticking = true;
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close menu on route change
  useEffect(() => {
    setIsMenuOpen(false);
  }, [location.pathname]);

  return (
    <>
      <header
        className={`relative w-full transition-colors duration-250 ${
          isScrolled
            ? 'bg-gradient-to-r from-white/95 via-[#FAF7F5]/95 to-[#F8EEF0]/90 backdrop-blur-md shadow-xs border-b border-[#EDE4E6]'
            : 'bg-gradient-to-r from-[#FAF7F5] via-[#FFF9FA] to-[#FAF7F5] border-b border-[#EDE4E6]/80'
        } py-3 sm:py-3.5`}
      >
        <div className="max-w-7xl mx-auto px-2 xs:px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">
            {/* Left: Luxury Editorial Hamburger Button with smooth micro-interaction */}
            <div className="flex items-center shrink-0">
              <button
                onClick={() => setIsMenuOpen(true)}
                className="group flex items-center gap-2 px-2.5 xs:px-3 sm:px-4 py-1.5 xs:py-2 rounded-full border border-[#EDE4E6] bg-white/80 hover:bg-white text-[#1E1A1D] hover:border-[#E85D75]/60 hover:shadow-xs active:scale-95 transition-all duration-200 cursor-pointer shadow-2xs"
                aria-label="Open menu"
                aria-expanded={isMenuOpen}
              >
                {/* 2-line icon with subtle hover motion */}
                <div className="w-4 h-3.5 flex flex-col justify-between py-0.5">
                  <span className="w-full h-0.5 bg-[#1E1A1D] rounded-full transition-all duration-200 group-hover:w-3/4 group-hover:bg-[#E85D75]" />
                  <span className="w-3/4 h-0.5 bg-[#E85D75] rounded-full transition-all duration-200 group-hover:w-full" />
                </div>
             
              </button>
            </div>

            {/* Center: Brand Logo + Desktop Navigation */}
            <div className="flex items-center gap-6 lg:gap-8">
              <Link to="/" className="inline-flex items-baseline gap-1 sm:gap-1.5 group select-none">
                <span className="font-extrabold text-[15px] xs:text-lg sm:text-2xl tracking-[-0.04em] text-[#1E1A1D] group-hover:text-[#C43B55] transition-colors whitespace-nowrap lowercase">
                  nails &amp; lashes
                </span>
                <span className="font-light text-[15px] xs:text-lg sm:text-2xl tracking-[-0.04em] text-[#6E6368] group-hover:text-[#C43B55] transition-colors whitespace-nowrap lowercase">
                  by neha
                </span>
              </Link>

              <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-5">
                {MAIN_NAV_ITEMS.map((item) => {
                  const isActive =
                    item.path === '/'
                      ? location.pathname === '/'
                      : location.pathname.startsWith(item.path);
                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      className={`text-xs font-medium tracking-wide transition-colors py-1 border-b-2 ${
                        isActive
                          ? 'text-[#1E1A1D] border-[#E85D75]'
                          : 'text-[#6E6368] border-transparent hover:text-[#1E1A1D] hover:border-[#EDE4E6]'
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
            </div>

            {/* Right: Functional Action Icons */}
            <div className="flex items-center justify-end space-x-0.5 xs:space-x-1 sm:space-x-1.5 shrink-0">
              {/* AI Stylist Pill CTA */}
              <Link
                to="/ai-stylist"
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-full border border-[#EDE4E6] bg-white/90 hover:bg-[#F8EEF0] hover:border-[#E85D75] text-[#1E1A1D] hover:text-[#E85D75] text-[11px] sm:text-xs font-semibold uppercase tracking-wider transition-all duration-200 shadow-2xs group mr-0.5"
                title="Launch AI Nail Stylist"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#E85D75] group-hover:rotate-12 transition-transform" />
                <span className="hidden xs:inline">AI Stylist</span>
              </Link>

              {/* Search Icon */}
              <button
                onClick={() => setIsSearchOpen(true)}
                className="p-1.5 sm:p-2.5 text-[#1E1A1D] hover:text-[#E85D75] hover:bg-white rounded-full transition-all duration-200 cursor-pointer active:scale-95"
                aria-label="Search catalog"
              >
                <Search className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>

              {/* Account Icon */}
              <Link
                to={isAuthenticated ? '/account' : '/login'}
                className="p-1.5 sm:p-2.5 text-[#1E1A1D] hover:text-[#E85D75] hover:bg-white rounded-full transition-all duration-200 hidden sm:flex active:scale-95"
                aria-label={isAuthenticated ? 'Account' : 'Sign In'}
              >
                <User className="w-4 h-4 sm:w-5 sm:h-5" />
              </Link>

              {/* Wishlist Icon with Live Count */}
              <Link
                to="/shop?wishlist=true"
                className="p-1.5 sm:p-2.5 text-[#1E1A1D] hover:text-[#E85D75] hover:bg-white rounded-full transition-all duration-200 relative active:scale-95"
                aria-label="Wishlist"
              >
                <Heart className="w-4 h-4 sm:w-5 sm:h-5" />
                {wishlistCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 w-3.5 h-3.5 sm:w-4 sm:h-4 bg-[#E85D75] text-white text-[8px] sm:text-[9px] font-bold rounded-full flex items-center justify-center shadow-xs animate-in zoom-in-75 duration-200">
                    {wishlistCount}
                  </span>
                )}
              </Link>

              {/* Shopping Bag Button with Live Cart Quantity */}
              <button
                onClick={openCart}
                className="p-1.5 sm:p-2.5 text-[#1E1A1D] hover:text-[#E85D75] hover:bg-white rounded-full transition-all duration-200 relative cursor-pointer active:scale-95"
                aria-label="Shopping bag"
              >
                <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5" />
                {itemsCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 w-3.5 h-3.5 sm:w-4 sm:h-4 bg-[#1E1A1D] text-white text-[8px] sm:text-[9px] font-bold rounded-full flex items-center justify-center shadow-xs animate-in zoom-in-75 duration-200">
                    {itemsCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Full Luxury Navigation Drawer Overlay */}
      <LuxuryMenuOverlay isOpen={isMenuOpen} onClose={() => setIsMenuOpen(false)} />

      {/* Global Search Overlay */}
      <SearchOverlay isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
    </>
  );
}
