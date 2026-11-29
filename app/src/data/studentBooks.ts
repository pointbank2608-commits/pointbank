export type ReadingLevel = '파닉스' | '첫 그림책' | '혼자 읽기' | '중등 리딩';

// Add a title only after its student reading page and distribution rights are ready.
export const studentBooks: readonly {
  level: ReadingLevel;
  title: string;
  cover: string;
  readPath: `/${string}`;
}[] = [];
