import { RouterProvider } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { OfflineBanner } from './components/common/OfflineBanner';
import { router } from './routes/router';

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <OfflineBanner />
        <RouterProvider router={router} />
      </ToastProvider>
    </AuthProvider>
  );
}
