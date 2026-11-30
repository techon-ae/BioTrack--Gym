import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AssistantDraft } from "@biometric/shared";

export type BranchFilter = "ALL" | string;

interface UiState {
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

  // Navigation tab state
  activeTab: string;
  setActiveTab: (tab: string) => void;

  // Global search query
  searchQuery: string;
  setSearchQuery: (query: string) => void;

  /** A request form the assistant filled in, waiting to be opened on My Requests. Not saved. */
  requestDraft: AssistantDraft | null;
  setRequestDraft: (draft: AssistantDraft | null) => void;

  // Audio / Visual telemetry alerts toggle
  soundEnabled: boolean;
  toggleSound: () => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      selectedBranch: "ALL",
      setSelectedBranch: (branch) => set({ selectedBranch: branch }),

      isSidebarCollapsed: true,
      toggleSidebar: () =>
        set((state) => ({ isSidebarCollapsed: !state.isSidebarCollapsed })),
      setSidebarCollapsed: (collapsed) => set({ isSidebarCollapsed: collapsed }),

      closedNavSections: [],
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

      activeTab: "dashboard",
      setActiveTab: (tab) => set({ activeTab: tab }),

      searchQuery: "",
      setSearchQuery: (query) => set({ searchQuery: query }),

      requestDraft: null,
      setRequestDraft: (draft) => set({ requestDraft: draft }),

      soundEnabled: true,
      toggleSound: () => set((state) => ({ soundEnabled: !state.soundEnabled })),
    }),
    {
      name: "biometric-mphasis-ui-store",
      version: 2,
      // v2: the sidebar starts as the slim icon rail for everyone once; people can still expand it.
      migrate: (state) => ({ ...(state as object), isSidebarCollapsed: true }),
      partialize: (state) => ({
        selectedBranch: state.selectedBranch,
        isSidebarCollapsed: state.isSidebarCollapsed,
        closedNavSections: state.closedNavSections,
        soundEnabled: state.soundEnabled,
      }),
    }
  )
);

