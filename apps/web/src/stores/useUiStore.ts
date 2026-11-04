import { create } from "zustand";
import { persist } from "zustand/middleware";

export type BranchFilter = "ALL" | string;

interface UiState {
  // Active branch selection (Bangalore vs Abu Dhabi vs All)
  selectedBranch: BranchFilter;
  setSelectedBranch: (branch: BranchFilter) => void;

  // Sidebar collapsed / expanded state
  isSidebarCollapsed: boolean;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;

  // Navigation tab state
  activeTab: string;
  setActiveTab: (tab: string) => void;

  // Global search query
  searchQuery: string;
  setSearchQuery: (query: string) => void;

  // Audio / Visual telemetry alerts toggle
  soundEnabled: boolean;
  toggleSound: () => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      selectedBranch: "ALL",
      setSelectedBranch: (branch) => set({ selectedBranch: branch }),

      isSidebarCollapsed: false,
      toggleSidebar: () =>
        set((state) => ({ isSidebarCollapsed: !state.isSidebarCollapsed })),
      setSidebarCollapsed: (collapsed) => set({ isSidebarCollapsed: collapsed }),

      activeTab: "dashboard",
      setActiveTab: (tab) => set({ activeTab: tab }),

      searchQuery: "",
      setSearchQuery: (query) => set({ searchQuery: query }),

      soundEnabled: true,
      toggleSound: () => set((state) => ({ soundEnabled: !state.soundEnabled })),
    }),
    {
      name: "biometric-mphasis-ui-store",
      partialize: (state) => ({
        selectedBranch: state.selectedBranch,
        isSidebarCollapsed: state.isSidebarCollapsed,
        soundEnabled: state.soundEnabled,
      }),
    }
  )
);

