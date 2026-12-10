"use client";

import type { ReactNode } from "react";
import { ChevronDown, Menu } from "lucide-react";

export function WorkspaceMenu({ children }: { children: ReactNode }) {
  return (
    <details className="sidebar compact-nav" onClick={(event) => {
      if (event.target instanceof Element && event.target.closest("a[href]") &&
          !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
        event.currentTarget.open = false;
      }
    }}>
      <summary className="workspace-menu-toggle">
        <Menu size={18} aria-hidden="true" />
        <span>Workspace menu</span>
        <ChevronDown size={16} aria-hidden="true" className="workspace-menu-chevron" />
      </summary>
      {children}
    </details>
  );
}
