import { Suspense, useEffect } from "react";
import { router } from "./routes";
import { RouterProvider } from "react-router";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { PageLoader } from "@/components/ui/loader";
import { registerAppNavigate } from "@/lib/appRouterNavigate";

export default function App() {
  useEffect(() => {
    registerAppNavigate((to) => {
      void router.navigate(to);
    });
    return () => {
      registerAppNavigate(null);
    };
  }, []);

  return (
    <ErrorBoundary>
      <Suspense fallback={<PageLoader text="Loading application..." />}>
        <RouterProvider router={router} />
      </Suspense>
    </ErrorBoundary>
  );
}
