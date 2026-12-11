import { FileText } from 'lucide-react';
import { Button } from '../../components/common/Button';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

/** Placeholder for legal/support pages whose content is still being written. */
export default function InfoPage({ title }) {
  useDocumentTitle(title);
  return (
    <div className="mx-auto max-w-2xl px-4 py-24 text-center">
      <FileText className="mx-auto h-10 w-10 text-primary" aria-hidden="true" />
      <h1 className="mt-4 text-3xl font-bold text-ink">{title}</h1>
      <p className="mt-3 text-muted">This page is being prepared and will be published before launch.</p>
      <Button to="/" variant="outline" className="mt-8">Back to home</Button>
    </div>
  );
}
