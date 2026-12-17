import { create } from "zustand";
import { persist } from "zustand/middleware";

export type BranchFilter = "ALL" | string;

export type Language = "en" | "ar";

interface UiState {
  language: Language;
  setLanguage: (language: Language) => void;

  // Active branch selection (Bangalore vs Abu Dhabi vs All)
  selectedBranch: BranchFilter;
  setSelectedBranch: (branch: BranchFilter) => void;

  // Sidebar collapsed / expanded state
  isSidebarCollapsed: boolean;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;

  // Sidebar sections the user has closed; every other section stays open
  closedNavSections: string[];
  setNavSectionOpen: (category: string, open: boolean) => void;
  /** Opens one section and closes every other (accordion). */
  openOnlyNavSection: (category: string, all: string[]) => void;

  /** A one-time "open the add form" request from the dashboard; the target page reads it once and clears it. */
  pendingAction: string | null;
  setPendingAction: (action: string | null) => void;

  // Navigation tab state
  activeTab: string;
  setActiveTab: (tab: string) => void;

  // Global search query
  searchQuery: string;
  setSearchQuery: (query: string) => void;

  /** A request form the assistant filled in, waiting to be opened on My Requests. Not saved. */

  // Audio / Visual telemetry alerts toggle
  soundEnabled: boolean;
  toggleSound: () => void;
}

/** Menu sections that start folded, so the first screen shows short headings instead of every page. */
export const DEFAULT_CLOSED_NAV = ["Inventory", "Members", "Company", "My Department"];

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      language: "en",
      setLanguage: (language) => set({ language }),

      selectedBranch: "ALL",
      setSelectedBranch: (branch) => set({ selectedBranch: branch }),

      isSidebarCollapsed: false,
      toggleSidebar: () =>
        set((state) => ({ isSidebarCollapsed: !state.isSidebarCollapsed })),
      setSidebarCollapsed: (collapsed) => set({ isSidebarCollapsed: collapsed }),

      closedNavSections: [...DEFAULT_CLOSED_NAV],
      setNavSectionOpen: (category, open) =>
        set((state) => {
          if (state.closedNavSections.includes(category) !== open) return state;
          return {
            closedNavSections: open
              ? state.closedNavSections.filter((name) => name !== category)
              : [...state.closedNavSections, category],
          };
        }),

      openOnlyNavSection: (category, all) => set({ closedNavSections: all.filter((name) => name !== category) }),

      pendingAction: null,
      setPendingAction: (action) => set({ pendingAction: action }),

      activeTab: "dashboard",
      setActiveTab: (tab) => set({ activeTab: tab }),

      searchQuery: "",
      setSearchQuery: (query) => set({ searchQuery: query }),


      soundEnabled: true,
      toggleSound: () => set((state) => ({ soundEnabled: !state.soundEnabled })),
    }),
    {
      name: "biometric-mphasis-ui-store",
      version: 6,
      // v6: the sidebar starts open (resets a rail left behind by the old Reports auto-collapse), with only the first sections unfolded; people can still collapse it.
      migrate: (state) => ({ ...(state as object), isSidebarCollapsed: false, closedNavSections: [...DEFAULT_CLOSED_NAV] }),
      partialize: (state) => ({
        language: state.language,
        selectedBranch: state.selectedBranch,
        isSidebarCollapsed: state.isSidebarCollapsed,
        closedNavSections: state.closedNavSections,
        soundEnabled: state.soundEnabled,
      }),
    }
  )
);

