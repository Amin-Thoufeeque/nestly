import { useEffect, useState } from "react";
import { initializeAuth } from "../infrastructure/api/axios";
import AppRoutes from "./router/route";

function App() {
  const [authInitialized, setAuthInitialized] = useState(false);

  useEffect(() => {
    async function initialize() {
      await initializeAuth();
      setAuthInitialized(true);
    }

    initialize();
  }, []);

  if (!authInitialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#091512] text-[#d8e2dd]">
        <p>Loading session...</p>
      </div>
    );
  }

  return <AppRoutes />;
}

export default App;