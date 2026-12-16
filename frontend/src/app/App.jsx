import { UserProvider } from "./provider/UserProvider";
import { useUser } from "./provider/UserContext";
import AppRoutes from "./router/route";

function AppContent() {
  const { loading } = useUser();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#091512] text-[#d8e2dd]">
        <p>Loading session...</p>
      </div>
    );
  }

  return <AppRoutes />;
}

function App() {
  return (
    <UserProvider>
      <AppContent />
    </UserProvider>
  );
}

export default App;
