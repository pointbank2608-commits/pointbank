import AnimationEpisodeLibrary from '../AnimationEpisodeLibrary';
import { lazyPage } from '../../lib/lazyPage';

const ChapterPractice = lazyPage(() => import('./StudentChapterPractice'));

export default function StudentEpisodePractice({ en }: { en: boolean }) {
  return <AnimationEpisodeLibrary student title={en ? 'Choose an episode' : '에피소드 선택'}
    renderDetail={(material, back) => <ChapterPractice key={material.episode.id} material={material} back={back} en={en} />} />;
}
