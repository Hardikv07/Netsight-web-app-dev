import { RouterProvider } from 'react-router-dom';
import { router } from './routes';
import { AuthProvider } from './context/AuthContext';

export default function App() {
  // Main app entry point
  return (
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  );
}
