/** One public search destination; account and invitation URLs stay out of search. */
export const SEARCH_SITE = {
  url: 'https://classddak.com/',
  name: '수업뚝딱',
  title: '수업뚝딱 · 재미있는 영어 수업 도구',
  description: '초등 영어 학원·공부방 선생님을 위한 수업 도구. 단어장 하나로 영어 수업 게임, 퀴즈, 파닉스, 워크시트까지 준비하세요.',
  image: 'https://classddak.com/brand/share-card.jpg',
} as const;

export function isSearchHome(pathname: string) {
  return pathname === '/';
}

/** Used before JavaScript runs, including the separate student/parent entries. */
export function privateSearchHtml(html: string) {
  return html.replace(
    /<!-- search:public:start -->[\s\S]*?<!-- search:public:end -->/,
    '<meta name="robots" content="noindex, follow" />',
  );
}

export const siteStructuredData = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  name: SEARCH_SITE.name,
  url: SEARCH_SITE.url,
  inLanguage: 'ko',
};
