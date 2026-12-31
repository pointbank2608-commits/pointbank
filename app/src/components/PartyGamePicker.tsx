import {DndContext,PointerSensor,closestCenter,useSensor,useSensors} from '@dnd-kit/core'
import {SortableContext,arrayMove,horizontalListSortingStrategy,useSortable} from '@dnd-kit/sortable'
import {CSS} from '@dnd-kit/utilities'
import {gameNames} from '../lib/liveParty'
import type {PartyGame} from '../lib/partyVillage'

const names={...gameNames,village:'영어 마을 대작전'}
const games:PartyGame[]=['quiz','race','village']
type Props={
  order:PartyGame[]
  editing:boolean
  preview:boolean
  players:number
  focus:PartyGame
  choose:(game:PartyGame)=>void
  remove:(game:PartyGame)=>void
  reorder:(order:PartyGame[])=>void
}

function Tile({game,order,editing,preview,players,focus,choose,remove,reorder}:Props & {game:PartyGame}){
  const index=order.indexOf(game)
  const selected=index>=0
  const movable=selected&&order.length>1&&!editing
  const disabled=editing||(game==='village'&&preview)||(!selected&&game!=='quiz'&&players>32)
  const removable=selected&&(game==='village'||order.some(g=>g!=='village'&&g!==game))
  const name=names[game]
  const {setNodeRef,setActivatorNodeRef,listeners,transform,transition,isDragging}=useSortable({id:game,disabled:!movable})
  return <div ref={setNodeRef} className={'ps-tile '+game}
    style={{transform:CSS.Transform.toString(transform),transition,zIndex:isDragging?2:undefined}}>
    <button type="button" ref={setActivatorNodeRef} {...listeners}
      className="ps-cover" aria-pressed={focus===game} disabled={disabled}
      data-movable={movable} data-dragging={isDragging}
      aria-label={name+(selected?' 설정':' 추가')}
      aria-description={selected?(index+1)+'번째'+(movable?', 방향키로 순서 변경':''):undefined}
      onKeyDown={e=>{
        if(!movable||!['ArrowLeft','ArrowRight'].includes(e.key))return
        e.preventDefault()
        e.stopPropagation()
        const to=index+(e.key==='ArrowLeft'?-1:1)
        if(to>=0&&to<order.length)reorder(arrayMove(order,index,to))
      }}
      onClick={()=>choose(game)}>
      <span aria-hidden="true">{selected?index+1:'＋'}</span>{name}
    </button>
    {removable&&<button type="button" className="ps-remove" disabled={editing} aria-label={name+' 빼기'} onClick={()=>remove(game)}>−</button>}
  </div>
}

export default function PartyGamePicker(props:Props){
  const {order,reorder}=props
  const sensors=useSensors(useSensor(PointerSensor,{activationConstraint:{distance:7}}))
  return <>
    <div className="ps-heading">
      <h2>게임 설정</h2>
      {order.length>1&&<span className="ps-reorder-hint">↔ 카드를 끌어 순서 변경</span>}
    </div>
    <DndContext sensors={sensors} collisionDetection={closestCenter} autoScroll={false}
      onDragEnd={({active,over})=>{
        const from=order.indexOf(active.id as PartyGame)
        const to=order.indexOf(over?.id as PartyGame)
        if(from>=0&&to>=0&&from!==to)reorder(arrayMove(order,from,to))
      }}>
      <SortableContext items={order} strategy={horizontalListSortingStrategy}>
        <div className="ps-picks" role="group" aria-label="오늘의 게임">
          {[...order,...games.filter(g=>!order.includes(g))].map(game=><Tile key={game} game={game} {...props}/>)}
        </div>
      </SortableContext>
    </DndContext>
    <span className="sr-only" aria-live="polite">{order.map(g=>names[g]).join(' 다음 ')}</span>
  </>
}
