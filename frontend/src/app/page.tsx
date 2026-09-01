import Link from 'next/link';
import { Bot, Shield, FileCheck2, ArrowRight } from 'lucide-react';

export default function Home() {
  return (
    <div className="flex-1 flex flex-col items-center justify-center px-4 py-20">
      <div className="text-center max-w-3xl mx-auto mb-16">
        <h1 className="text-5xl md:text-6xl font-extrabold tracking-tight mb-6 bg-gradient-to-r from-sky-400 to-indigo-500 bg-clip-text text-transparent">
          AI reviews code.<br />Blockchain proves it.
        </h1>
        <p className="text-xl text-slate-400 mb-8 max-w-2xl mx-auto">
          PRProof is a decentralized code review platform. Get AI-powered security insights on your pull requests, and immutably anchor the results on the Ethereum network.
        </p>
        <Link 
          href="/review" 
          className="inline-flex items-center justify-center gap-2 bg-sky-500 hover:bg-sky-600 text-white px-8 py-4 rounded-lg font-semibold text-lg transition-all hover:scale-105 active:scale-95"
        >
          Start Reviewing
          <ArrowRight className="w-5 h-5" />
        </Link>
      </div>

      <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
          <div className="w-12 h-12 bg-sky-500/10 text-sky-400 rounded-lg flex items-center justify-center mb-4">
            <Bot className="w-6 h-6" />
          </div>
          <h3 className="text-xl font-semibold text-white mb-2">AI Review</h3>
          <p className="text-slate-400">Deep static analysis using advanced AI models to identify security vulnerabilities, bugs, and best practice violations.</p>
        </div>
        
        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
          <div className="w-12 h-12 bg-purple-500/10 text-purple-400 rounded-lg flex items-center justify-center mb-4">
            <FileCheck2 className="w-6 h-6" />
          </div>
          <h3 className="text-xl font-semibold text-white mb-2">Cryptographic Hash</h3>
          <p className="text-slate-400">Every review generates a unique SHA-256 hash based on canonical JSON, ensuring the review results can never be tampered with.</p>
        </div>

        <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl">
          <div className="w-12 h-12 bg-indigo-500/10 text-indigo-400 rounded-lg flex items-center justify-center mb-4">
            <Shield className="w-6 h-6" />
          </div>
          <h3 className="text-xl font-semibold text-white mb-2">Blockchain Proof</h3>
          <p className="text-slate-400">Anchored directly to the Sepolia testnet. Anyone can independently verify that a specific review was performed at a specific time.</p>
        </div>
      </div>
    </div>
  );
}
