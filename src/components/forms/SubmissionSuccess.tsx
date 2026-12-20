import { Check } from 'lucide-react';

export function SubmissionSuccess({ title, message }: { title: string; message: string }) {
  return <div role="status" className="flex flex-1 min-h-80 flex-col items-center justify-center text-center space-y-6 p-8">
    <div className="w-16 h-16 rounded-full bg-green-500/20 flex items-center justify-center text-green-500"><Check size={32} /></div>
    <div><h2 className="font-sans text-h2 font-bold mb-2">{title}</h2><p className="text-caption opacity-60 max-w-xl">{message}</p></div>
  </div>;
}
