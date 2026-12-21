import { useEffect } from 'react';
import { useStore } from '../context/StoreContext';
import { STORE_BRANDING } from '../../store.config';

interface SeoProps {
  title: string;
  description: string;
  noIndex?: boolean;
  canonicalPath?: string;
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>>;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
}

export function SeoHead({ title, description, noIndex = false, canonicalPath, jsonLd }: SeoProps) {
  const { storeConfig } = useStore();
  const brandName = storeConfig?.storeName || STORE_BRANDING.storeName;

  useEffect(() => {
    const fullTitle = title.includes(brandName) ? title : `${title} — ${brandName}`;
    document.title = fullTitle;
    upsertMeta('name', 'description', description);
    upsertMeta('property', 'og:site_name', brandName);
    upsertMeta('property', 'og:title', fullTitle);
    upsertMeta('property', 'og:description', description);
    upsertMeta('name', 'twitter:title', fullTitle);
    upsertMeta('name', 'twitter:description', description);
    upsertMeta('name', 'robots', noIndex ? 'noindex, nofollow' : 'index, follow');

    const canonicalUrl =
      window.location.origin + (canonicalPath || window.location.pathname);
    let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = canonicalUrl;
    upsertMeta('property', 'og:url', canonicalUrl);

    const existingScript = document.getElementById('store-jsonld');
    if (existingScript) existingScript.remove();

    if (jsonLd) {
      const script = document.createElement('script');
      script.type = 'application/ld+json';
      script.id = 'store-jsonld';
      script.text = JSON.stringify(jsonLd);
      document.head.appendChild(script);
    }

    return () => {
      const script = document.getElementById('store-jsonld');
      if (script) script.remove();
    };
  }, [brandName, title, description, noIndex, canonicalPath, jsonLd]);

  return null;
}
