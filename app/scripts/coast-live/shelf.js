// Loaded only on the loopback teacher screen. Supabase uses the signed-in
// teacher's own permissions, never a service key or the student relay.
function createReader(client,profile,library=gameLibrary){
 const academy=profile.academy_id
 function query(grammar,fields){
  const q=client.from(grammar?'teacher_grammar_blocks':'word_lists').select(fields).eq('academy_id',academy)
  return grammar?q.eq('owner_id',profile.id):q
 }
 async function list(category){
  const grammar=category==='grammar',out=[]
  for(let offset=0;;offset+=200){
   const q=query(grammar,grammar?'id,name:block->content->>name,title:block->focus->>title':'id,name,kind,group_name')
   const {data,error}=await q.order('created_at',{ascending:false}).order('id').range(offset,offset+199)
   if(error)throw error
   for(const r of data){
    if(!grammar&&(r.kind==='sentence'?'sentence':'word')!==category)continue
    out.push({id:'my:'+category+':'+r.id,name:r.title||r.name||'제목 없음',group:r.group_name})
   }
   if(data.length<200)return out
  }
 }
 async function read(source){
  const [,category,id]=source.split(':'),grammar=category==='grammar'
  const {data,error}=await query(grammar,grammar?'id,block':'id,name,kind,items').eq('id',id).maybeSingle()
  if(error)throw error
  if(!data)throw Error('자료가 삭제됐거나 열 수 없어요. 다른 자료를 선택해 주세요.')
  const pack=library.convert(data,grammar)
  if(pack.id===source&&pack.count<2&&!grammar){
   const rows=Array.isArray(data.items)?data.items:[]
   const empty=rows.filter(item=>!item?.meaning?.trim()).length
   if(!rows.length)throw Error('비어 있는 자료예요. 다른 자료를 선택해 주세요.')
   const problem=Error('전체 '+rows.length+'개 중 출제 가능 '+pack.count+'개 · 뜻 없음 '+empty+'개. 서로 다른 영어와 뜻 두 쌍 또는 어순 문제로 쓸 수 있는 영어 문장 두 개가 필요해요.')
   problem.preview=rows.slice(0,5).map(item=>[item?.word||'영어 없음',item?.meaning||'해석 없음'])
   throw problem
  }
  if(pack.id!==source||pack.count<2)throw Error('출제 가능한 항목이 2개 이상 필요해요. 중복, 빈 뜻, 긴 문장이나 그림이 필요한 문제는 제외해요.')
  return pack
 }
 return {list,read}
}
if(typeof module!=='undefined')module.exports={createReader}
