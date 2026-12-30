// dhanish — 30-12-2026: Supabase-authoritative ProductContext (never uses mock/localStorage products when Supabase is configured)

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  getProducts,
  getCategories,
  getCollections,
  getLocalProducts,
} from '../services/productService';
import { isSupabaseConfigured } from '../services/supabase';
import { useAdminAuth } from './AdminAuthContext';

const ProductContext = createContext(null);

export const ProductProvider = ({ children }) => {
  const { isAdminAuthenticated } = useAdminAuth();
  const useCloud = isSupabaseConfigured();

  const [products, setProducts] = useState(() => {
    if (useCloud) return [];
    try {
      return getLocalProducts().filter((p) => p.status === 'Active');
    } catch {
      return [];
    }
  });

  const [allAdminProducts, setAllAdminProducts] = useState(() => {
    if (useCloud) return [];
    try {
      return getLocalProducts();
    } catch {
      return [];
    }
  });

  const [categories, setCategories] = useState([]);
  const [collections, setCollections] = useState([]);
  const [loading, setLoading] = useState(useCloud);
  const [error, setError] = useState(null);

  const refreshProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const tasks = [
        getProducts({ isAdmin: false }),
        getCategories(),
        getCollections(),
      ];
      if (isAdminAuthenticated) {
        tasks.push(getProducts({ isAdmin: true }));
      }

      const [pubProds, cats, cols, adminProds] = await Promise.all(tasks);

      setProducts(pubProds);
      setCategories(cats);
      setCollections(cols);
      setAllAdminProducts(isAdminAuthenticated ? adminProds || [] : pubProds);
    } catch (err) {
      setError(err.message || 'Unable to load storefront catalogue right now.');
    } finally {
      setLoading(false);
    }
  }, [isAdminAuthenticated]);

  useEffect(() => {
    refreshProducts();
  }, [refreshProducts]);

  const getProductBySlug = useCallback(
    (slug) => {
      if (!slug) return null;
      const targetSlug = slug.toLowerCase();
      return (
        allAdminProducts.find((p) => p.slug?.toLowerCase() === targetSlug) ||
        products.find((p) => p.slug?.toLowerCase() === targetSlug) ||
        null
      );
    },
    [allAdminProducts, products]
  );

  const getProductById = useCallback(
    (id) =>
      allAdminProducts.find((p) => p.id === id) ||
      products.find((p) => p.id === id) ||
      null,
    [allAdminProducts, products]
  );

  return (
    <ProductContext.Provider
      value={{
        products,
        allAdminProducts,
        categories,
        collections,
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
