import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { isSearchHome, SEARCH_SITE, siteStructuredData } from '../lib/searchMetadata';

function meta(attribute: 'name' | 'property', key: string, content: string) {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.content = content;
}

/** Keep metadata correct when React Router navigates without fetching new HTML. */
export default function SearchMetadata() {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    const home = isSearchHome(pathname);
    meta('name', 'robots', home ? 'index, follow, max-image-preview:large' : 'noindex, follow');
    document.head.querySelectorAll('link[rel="canonical"], meta[property^="og:"], meta[name^="twitter:"], #search-site-data, meta[name="description"]').forEach(node => node.remove());
    if (!home) return;

    meta('name', 'description', SEARCH_SITE.description);
    const canonical = document.createElement('link');
    canonical.rel = 'canonical';
    canonical.href = SEARCH_SITE.url;
    document.head.appendChild(canonical);
    for (const [key, value] of Object.entries({
      'og:type': 'website', 'og:site_name': SEARCH_SITE.name, 'og:locale': 'ko_KR',
      'og:title': SEARCH_SITE.title, 'og:description': SEARCH_SITE.description,
      'og:url': SEARCH_SITE.url, 'og:image': SEARCH_SITE.image,
      'og:image:type': 'image/jpeg', 'og:image:width': '1200', 'og:image:height': '630',
      'og:image:alt': '파란 책과 노란 말풍선, 수업뚝딱 · 영어를 더 재미있게!!',
    })) meta('property', key, value);
    meta('name', 'twitter:card', 'summary_large_image');
    const structured = document.createElement('script');
    structured.id = 'search-site-data';
    structured.type = 'application/ld+json';
    structured.textContent = JSON.stringify(siteStructuredData);
    document.head.appendChild(structured);
  }, [pathname]);
  return null;
}
