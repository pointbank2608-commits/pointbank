import type { MaterialDispatch } from './materialDispatch';

const database = 'classbank-material-dispatches';
function open(): Promise<IDBDatabase> {
  return new Promise((resolve,reject) => {
    const request=indexedDB.open(database,1);
    request.onupgradeneeded=()=>request.result.createObjectStore('receipts');
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}
async function stored(key:string, value?:MaterialDispatch|null): Promise<MaterialDispatch|undefined> {
  const db=await open();
  try {
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('receipts',value===undefined?'readonly':'readwrite');
      const table=tx.objectStore('receipts');
      const request=value===undefined?table.get(key):value===null?table.delete(key):table.put(value,key);
      tx.oncomplete=()=>resolve(value===undefined?request.result:undefined);
      tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
    });
  } finally { db.close(); }
}
export function indexedReceipt(key:string) {
  try { return JSON.parse(localStorage.getItem(key)||'null')?.storage==='indexedDB'; } catch { return false; }
}
export async function readDispatchReceipt(key:string):Promise<MaterialDispatch|null> {
  const marker=JSON.parse(localStorage.getItem(key)||'null');
  const value=marker?.storage==='indexedDB'?await stored(key):marker;
  if(!value?.request || !Array.isArray(value.studentIds) || !value.studentIds.length) throw Error('dispatch_receipt_missing');
  return value;
}
export async function saveDispatchReceipt(key:string,value:MaterialDispatch) {
  if(value.draft?.vocabulary) {
    try {
      await stored(key,value);
      localStorage.setItem(key,JSON.stringify({storage:'indexedDB',request:value.request}));
      return;
    } catch { /* A small request can still use the original durable storage. */ }
  }
  localStorage.setItem(key,JSON.stringify(value));
}
export async function clearDispatchReceipt(key:string) {
  const indexed=indexedReceipt(key);
  localStorage.removeItem(key);
  if(indexed) try { await stored(key,null); } catch { /* The dispatch is already acknowledged; no retry marker remains. */ }
}
