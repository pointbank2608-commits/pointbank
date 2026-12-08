import { supabase } from './supabase';

export interface PostMedia { path: string; kind: 'image' | 'video' }
export interface PostComment { id: string; body: string; author_name: string; created_at: string }
export interface ClassPost extends PostComment {
  title?: string | null;
  kind?: 'lesson' | 'announcement';
  class_name?: string;
  student_id: string | null;
  recipient_count?: number | null;
  comments_open: boolean;
  attachments: PostMedia[];
  comments: PostComment[];
}
export async function postRpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data as T;
}
export const mediaTypes: Record<string, string> = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif',
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov', 'video/ogg': 'ogv',
};
export async function uploadPostMedia(file: File, path: string) {
  const {error} = await supabase.storage.from('class-post-media').upload(path, file, {contentType: file.type, upsert:false});
  // A retry can follow a successful upload whose acknowledgment was lost. Each file has its own immutable UUID.
  if (error && !('statusCode' in error && String(error.statusCode)==='409') && error.message!=='The resource already exists') throw error;
}
export async function discardPostMedia(paths: string[]) {
  if (paths.length === 0) return;
  const { error } = await supabase.storage.from('class-post-media').remove(paths);
  if (error) throw error;
}
export async function readPostMedia(postId: string, path: string, signal: AbortSignal, token?: string) {
  if (!token) {
    const { data, error } = await supabase.storage.from('class-post-media').download(path);
    if (error) throw error;
    return data;
  }
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  const response = await fetch(import.meta.env.VITE_SUPABASE_URL + '/functions/v1/class-post-media', {
    method:'POST', signal, cache:'no-store',
    headers:{'Content-Type':'application/json', apikey:key, Authorization:'Bearer '+key},
    body:JSON.stringify({token, postId, path}),
  });
  if (!response.ok) throw new Error('attachment_unavailable');
  return response.blob();
}
