import { useRef } from "react";
import { RouterProvider, Routes, Route } from "react-router-dom";
import "./index.css";
import { createAppRouter } from "./lib/appRouter";
import { Home } from "./Views/pages/Home";
import { Nugget } from "./Views/pages/Nugget";
import { Vault } from "./Views/pages/Vault";
import { IngotPage } from "./Views/pages/Ingot";
import { Smelt } from "./Views/pages/Smelt";
import { Tags } from "./Views/pages/Tags";
import { CloseGuard } from "./components/CloseGuard";
import { BreadcrumbTracker } from "./components/navigation/BreadcrumbTracker";
import { Sidebar } from "./components/navigation/Sidebar";
import { QuickJump, type QuickJumpHandle } from "./components/navigation/QuickJump";
import { useSidebarLayout } from "./components/navigation/useSidebarLayout";

function Shell() {
  const sidebarLayout = useSidebarLayout();
  const quickJump = useRef<QuickJumpHandle>(null);
  return (
    <div className="flex h-screen bg-background text-foreground overflow-hidden font-sans flex-col">
      {/* Sticky top-level header external to page views */}
      <BreadcrumbTracker
        sidebarCollapsed={sidebarLayout.collapsed}
        onToggleSidebar={sidebarLayout.toggle}
        onSearch={(query) => quickJump.current?.open(query)}
      />

      <div className="flex min-h-0 flex-1">
        <Sidebar layout={sidebarLayout} />
        <main className="flex-1 overflow-y-auto p-6">
          <Routes>
            <Route path="/home" element={<Home />} />
            <Route path="/" element={<Home />} />
            <Route path="/smelt" element={<Smelt />} />
            <Route path="/tags" element={<Tags />} />
            <Route path="/vault" element={<Vault />} />
            <Route path="/vault/:ingotId" element={<IngotPage />} />
            {/* Dynamic breadcrumb routes */}
            <Route path="/shafts/:shaftId" element={<Home />} />
            <Route path="/shafts/:shaftId/veins/:veinId" element={<Home />} />
            <Route path="/shafts/:shaftId/veins/:veinId/nuggets/:nuggetId" element={<Nugget />} />
          </Routes>
        </main>
      </div>
      <QuickJump ref={quickJump} />
      <CloseGuard />
    </div>
  );
}

// A data router, which `useBlocker` needs (the smelt page warns before losing work). It has one
// catch-all route, so the pages are still matched by <Routes> inside the shell.
const router = createAppRouter([{ path: "*", element: <Shell /> }]);

export function App() {
  return <RouterProvider router={router} />;
}

export default App;
