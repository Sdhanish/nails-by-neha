import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { getProducts, getCategories, getProductBySlug as fetchBySlug, getLocalProducts } from '../services/productService';

const ProductContext = createContext(null);

export const ProductProvider = ({ children }) => {
  const [products, setProducts] = useState(() => {
    try {
      const items = getLocalProducts();
      return items.filter((p) => p.status === 'Active');
    } catch {
      return [];
    }
  });
  const [allAdminProducts, setAllAdminProducts] = useState(() => {
    try {
      return getLocalProducts();
    } catch {
      return [];
    }
  });
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Fetch both published storefront products and admin products
  const refreshProducts = useCallback(async () => {
    setLoading(true);
    try {
      const [pubProds, adminProds, cats] = await Promise.all([
        getProducts({ isAdmin: false }),
        getProducts({ isAdmin: true }),
        getCategories(),
      ]);

      setProducts(pubProds);
      setAllAdminProducts(adminProds);
      setCategories(cats);
      setError(null);
    } catch (err) {
      console.error('[ProductContext.refreshProducts error]', err);
      setError(err.message || 'Failed to load products');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProducts();
  }, [refreshProducts]);

  const getProductBySlug = useCallback(
    (slug) => {
      if (!slug) return null;
      const targetSlug = slug.toLowerCase();
      // Synchronous local storage check first for real-time consistency
      try {
        const local = getLocalProducts();
        const localFound = local.find((p) => p.slug?.toLowerCase() === targetSlug);
        if (localFound) return localFound;
      } catch {}
      // Fallback to in-memory state
      const found =
        allAdminProducts.find((p) => p.slug?.toLowerCase() === targetSlug) ||
        products.find((p) => p.slug?.toLowerCase() === targetSlug);
      return found || null;
    },
    [allAdminProducts, products]
  );

  const getProductById = useCallback(
    (id) => {
      return allAdminProducts.find((p) => p.id === id) || products.find((p) => p.id === id) || null;
    },
    [allAdminProducts, products]
  );

  return (
    <ProductContext.Provider
      value={{
        products, // Published Active products for customer storefront
        allAdminProducts, // All products (Draft, Active, Archived) for Admin
        categories,
        loading,
        error,
        refreshProducts,
        getProductBySlug,
        getProductById,
      }}
    >
      {children}
    </ProductContext.Provider>
  );
};

export const useProducts = () => {
  const context = useContext(ProductContext);
  if (!context) {
    throw new Error('useProducts must be used within a ProductProvider');
  }
  return context;
};
