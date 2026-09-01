'use client';

import { useAccount } from 'wagmi';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import { useGetReviewsByReviewer, useGetReviewerStats } from '@/hooks/useContract';
import { Shield, AlertTriangle, Info, ShieldAlert } from 'lucide-react';

export default function DashboardPage() {
  const { address, isConnected } = useAccount();

  const { data: stats } = useGetReviewerStats(address);
  const { data: reviewIds, isLoading: isIdsLoading } = useGetReviewsByReviewer(address);

  if (!isConnected) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-12 text-center max-w-md w-full">
          <Shield className="w-16 h-16 text-sky-500 mx-auto mb-6" />
          <h2 className="text-2xl font-bold text-white mb-4">Connect Wallet</h2>
          <p className="text-slate-400 mb-8">
            Connect your wallet to view your anchored PR reviews and statistics.
          </p>
          <div className="flex justify-center">
            <ConnectButton />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-12 max-w-6xl">
      <div className="mb-10">
        <h1 className="text-3xl font-bold text-white mb-2">Reviewer Dashboard</h1>
        <p className="text-slate-400">Your decentralized code review history</p>
      </div>

      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-12">
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl">
            <h3 className="text-slate-500 text-sm font-medium mb-1">Total Anchored</h3>
            <p className="text-3xl font-bold text-white">{stats[0].toString()}</p>
          </div>
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl">
            <div className="flex items-center gap-2 mb-1">
              <ShieldAlert className="w-4 h-4 text-red-400" />
              <h3 className="text-slate-500 text-sm font-medium">High Risk</h3>
            </div>
            <p className="text-3xl font-bold text-white">{stats[3].toString()}</p>
          </div>
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl">
            <div className="flex items-center gap-2 mb-1">
              <AlertTriangle className="w-4 h-4 text-yellow-400" />
              <h3 className="text-slate-500 text-sm font-medium">Medium Risk</h3>
            </div>
            <p className="text-3xl font-bold text-white">{stats[2].toString()}</p>
          </div>
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-xl">
            <div className="flex items-center gap-2 mb-1">
              <Info className="w-4 h-4 text-green-400" />
              <h3 className="text-slate-500 text-sm font-medium">Low Risk</h3>
            </div>
            <p className="text-3xl font-bold text-white">{stats[1].toString()}</p>
          </div>
        </div>
      )}

      <div>
        <h2 className="text-xl font-semibold text-white mb-6">Anchored Review IDs</h2>
        
        {isIdsLoading ? (
          <div className="text-slate-400">Loading history...</div>
        ) : !reviewIds || reviewIds.length === 0 ? (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center text-slate-400">
            No anchored reviews found for this wallet.
          </div>
        ) : (
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <ul className="divide-y divide-slate-800">
              {reviewIds.map((id, i) => (
                <li key={i} className="p-4 hover:bg-slate-800/50 transition-colors flex items-center justify-between">
                  <span className="font-mono text-sm text-slate-300 break-all">{id}</span>
                  <a href={`/verify?id=${id}`} className="text-sm text-sky-400 hover:text-sky-300 ml-4 shrink-0">
                    Verify &rarr;
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
