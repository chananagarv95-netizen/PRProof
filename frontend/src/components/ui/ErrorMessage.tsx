import { AlertCircle } from 'lucide-react';

export function ErrorMessage({ title = 'Error', message }: { title?: string; message: string }) {
  return (
    <div className="bg-red-500/10 border border-red-500/50 text-red-400 p-4 rounded-lg flex items-start gap-3">
      <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" />
      <div>
        <h4 className="font-semibold text-red-300">{title}</h4>
        <p className="text-sm mt-1">{message}</p>
      </div>
    </div>
  );
}
