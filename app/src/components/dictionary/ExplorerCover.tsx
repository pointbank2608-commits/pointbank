import { dictionaryScene } from '../../lib/dictionaryScenes';
import { worldFor } from '../../lib/wordWorlds';

export default function ExplorerCover({ category = '과학' }: {category?: string}) {
  const scene = dictionaryScene(category);
  const style = scene.image ? {backgroundImage: 'url('+scene.image+')',backgroundSize:'cover',backgroundPosition:'center'} : worldFor(category).background;
  return <div aria-hidden="true" className="relative h-full w-full overflow-hidden" style={{...style, minHeight:80}}>
    <span className="material-symbols-outlined absolute bottom-2 right-2 rounded-full bg-white p-1 text-blue-700 shadow">travel_explore</span>
  </div>;
}
