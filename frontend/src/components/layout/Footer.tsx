export default function Footer() {
  return (
    <footer className="border-t border-slate-800 bg-slate-900/50 py-6">
      <div className="container mx-auto px-4 text-center text-slate-400 text-sm">
        <p>&copy; {new Date().getFullYear()} PRProof. Built for security and transparency.</p>
      </div>
    </footer>
  );
}
