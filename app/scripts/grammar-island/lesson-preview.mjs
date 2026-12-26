// Run from app/ with node scripts/grammar-island/lesson-preview.mjs
import {build,preview} from 'vite'
import {cpSync} from 'node:fs'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
process.env.VITE_SUPABASE_URL='http://127.0.0.1:54321'
process.env.VITE_SUPABASE_ANON_KEY='local-check-only'
process.env.VITE_LEARNING_SENSORS_ENABLED='false'
const options={configFile:false,envFile:false,logLevel:'error',build:{outDir:'node_modules/.tmp/island-preview',copyPublicDir:false,
  rolldownOptions:{input:'scripts/grammar-island/lesson.html'}}}
await build({...options,plugins:[react(),tailwind()]})
cpSync('public/grammar-scenes',options.build.outDir+'/grammar-scenes',{recursive:true})
if(!process.argv.includes('--build-only')){
  const server=await preview({...options,preview:{host:'127.0.0.1',port:61743,strictPort:true}})
  console.log(server.resolvedUrls.local[0]+'scripts/grammar-island/lesson.html')
}
