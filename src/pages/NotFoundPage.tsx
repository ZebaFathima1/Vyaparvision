import { Link } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo';

export function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#F5F6F8] dark:bg-[#090B10] p-6 text-center space-y-5">
      <BrandLogo />
      <p className="font-mono text-6xl font-bold text-[#2553EB] tabular-nums">404</p>
      <h1 className="font-display font-bold text-2xl text-[#0E1322] dark:text-white">Page not found</h1>
      <p className="text-sm text-[#64748B] max-w-sm">
        The route you tried to open does not exist. Return to the home page or your shop dashboard.
      </p>
      <div className="flex gap-3">
        <Link to="/" className="px-4 py-2 rounded-lg border border-[#E5E7EB] bg-white dark:bg-[#111520] text-sm font-semibold">
          Home
        </Link>
        <Link to="/dashboard" className="px-4 py-2 rounded-lg bg-[#0E1322] text-white text-sm font-semibold hover:bg-[#2553EB]">
          Dashboard
        </Link>
      </div>
    </div>
  );
}
