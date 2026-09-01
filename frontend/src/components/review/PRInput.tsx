import { useState } from 'react';
import { Search, Loader2 } from 'lucide-react';

export function PRInput({ 
  onFetch, 
  isFetching 
}: { 
  onFetch: (url: string) => void; 
  isFetching: boolean;
}) {
  const [url, setUrl] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (url.trim()) {
      onFetch(url.trim());
    }
  };

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-3xl mx-auto mb-8">
      <div className="relative flex items-center">
        <Search className="absolute left-4 w-5 h-5 text-slate-500" />
        <input
          type="url"
          required
          placeholder="https://github.com/owner/repo/pull/123"
          className="w-full bg-slate-900 border border-slate-700 text-white placeholder-slate-500 pl-12 pr-32 py-4 rounded-xl focus:outline-none focus:ring-2 focus:ring-sky-500/50 transition-shadow"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          disabled={isFetching}
        />
        <button
          type="submit"
          disabled={isFetching || !url.trim()}
          className="absolute right-2 bg-sky-500 hover:bg-sky-600 disabled:bg-slate-800 disabled:text-slate-500 text-white px-6 py-2 rounded-lg font-medium transition-colors flex items-center gap-2"
        >
          {isFetching ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
          {isFetching ? 'Fetching...' : 'Fetch PR'}
        </button>
      </div>
    </form>
  );
}
