// Run from app/ with node scripts/english-arcade/lesson-preview.mjs
import {build,preview} from 'vite'
import {cpSync} from 'node:fs'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
process.env.VITE_SUPABASE_URL='http://127.0.0.1:54321'
process.env.VITE_SUPABASE_ANON_KEY='local-check-only'
process.env.VITE_LEARNING_SENSORS_ENABLED='false'
const options={configFile:false,envFile:false,logLevel:'error',build:{outDir:'node_modules/.tmp/arcade-preview',copyPublicDir:false,
  rolldownOptions:{input:'scripts/english-arcade/lesson.html'}}}
await build({...options,plugins:[react(),tailwind()]})
for(const dir of ['grammar-scenes','covers','skins/adventure']){
  cpSync('public/'+dir,options.build.outDir+'/'+dir,{recursive:true})
}
if(!process.argv.includes('--build-only')){
  const server=await preview({...options,preview:{host:'127.0.0.1',port:61759,strictPort:true}})
  console.log(server.resolvedUrls.local[0]+'scripts/english-arcade/lesson.html')
}
