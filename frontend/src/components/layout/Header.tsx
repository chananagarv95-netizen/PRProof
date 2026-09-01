import Link from 'next/link';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import { ShieldCheck } from 'lucide-react';

export default function Header() {
  return (
    <header className="border-b border-slate-800 bg-slate-900/50">
      <div className="container mx-auto px-4 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2 text-xl font-bold text-white">
          <ShieldCheck className="w-6 h-6 text-sky-500" />
          <span>PRProof</span>
        </Link>
        <nav className="flex items-center gap-6">
          <Link href="/review" className="text-slate-300 hover:text-white transition-colors">Review</Link>
          <Link href="/verify" className="text-slate-300 hover:text-white transition-colors">Verify</Link>
          <Link href="/dashboard" className="text-slate-300 hover:text-white transition-colors">Dashboard</Link>
          <ConnectButton />
        </nav>
      </div>
    </header>
  );
}
