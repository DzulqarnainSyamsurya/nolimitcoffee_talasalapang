import bundledMenu from '@/src/data/menu.json';
import type { MenuCatalogResponse } from '@/src/types/menu';

const MENU_CACHE_KEY = 'nolimit-menu-cache-v1';

export interface MenuService {
  getMenu(): Promise<MenuCatalogResponse>;
}

class HybridMenuService implements MenuService {
  async getMenu(): Promise<MenuCatalogResponse> {
    try {
      const response = await fetch('/api/menu', {
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = (await response.json()) as MenuCatalogResponse;
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(MENU_CACHE_KEY, JSON.stringify(data));
        } catch {
          // Ignore storage quota errors
        }
      }
      return data;
    } catch {
      if (typeof window !== 'undefined') {
        const cached = window.localStorage.getItem(MENU_CACHE_KEY);
        if (cached) {
          try {
            return JSON.parse(cached) as MenuCatalogResponse;
          } catch {
            // Fall through to bundled JSON
          }
        }
      }
      return bundledMenu as MenuCatalogResponse;
    }
  }
}

export const menuService: MenuService = new HybridMenuService();
