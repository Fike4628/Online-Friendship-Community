import { useEffect } from 'react';

export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · Online Friendship Community` : 'Online Friendship Community';
  }, [title]);
}
